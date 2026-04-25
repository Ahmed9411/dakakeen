import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { registerPushToken, unregisterPushToken } from '../services/notifications';
import { isAdminEmail } from '../constants/admin';
import type { Profile, UserRole } from '../types';

/** Roles a user is permitted to choose during signup. */
export type SignupRole = Extract<UserRole, 'customer' | 'business_owner'>;

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  role: UserRole;
  /**
   * True only when BOTH conditions hold:
   *   1. The user's email is on the client allowlist (src/constants/admin).
   *   2. The user's DB profile.role is 'admin' (set by the DB trigger,
   *      which is itself gated by public.admin_emails).
   * Either signal alone is insufficient — defence in depth.
   */
  isAdmin: boolean;
  isLoading: boolean;
  isDemoMode: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string, fullName: string, role: SignupRole) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  updateProfile: (updates: Partial<Profile>) => Promise<{ error: Error | null }>;
  refreshProfile: () => Promise<void>;
  setDemoRole: (role: UserRole) => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

const DEMO_PROFILE: Profile = {
  id: 'demo-user',
  full_name: 'Demo User',
  role: 'customer',
  email: 'demo@dakakeen.com',
  created_at: new Date().toISOString(),
};

// How many times to retry fetchProfile if the row doesn't exist yet
// (the handle_new_user trigger runs async and may lag behind the signUp response)
const MAX_RETRIES = 6;
const RETRY_DELAY_MS = 800;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [demoProfile, setDemoProfile] = useState<Profile>(DEMO_PROFILE);

  const isDemoMode = !isSupabaseConfigured;

  // Track whether initial auth resolution has happened to avoid
  // a race where onAuthStateChange fires before getSession resolves.
  const resolvedRef = useRef(false);

  const fetchProfile = useCallback(async (userId: string, attempt = 0): Promise<void> => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) {
        // PGRST116 = "no rows returned" — profile not yet created by trigger
        if (error.code === 'PGRST116' && attempt < MAX_RETRIES) {
          await new Promise(res => setTimeout(res, RETRY_DELAY_MS));
          return fetchProfile(userId, attempt + 1);
        }
        console.warn('[Auth] fetchProfile failed:', error.message);
        return;
      }

      if (data) setProfile(data as Profile);
    } catch (err) {
      console.warn('[Auth] fetchProfile error:', err);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) await fetchProfile(user.id);
  }, [user, fetchProfile]);

  useEffect(() => {
    if (isDemoMode) {
      setIsLoading(false);
      return;
    }

    // Resolve initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!resolvedRef.current) {
        resolvedRef.current = true;
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.user) {
          fetchProfile(session.user.id).finally(() => setIsLoading(false));
        } else {
          setIsLoading(false);
        }
      }
    });

    // Subscribe to future auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);

      if (session?.user) {
        fetchProfile(session.user.id);
        registerPushToken(session.user.id);
      } else {
        setProfile(null);
      }

      // If getSession hasn't resolved yet (e.g. cold start),
      // this callback fires first — unblock the loading state.
      if (!resolvedRef.current) {
        resolvedRef.current = true;
        setIsLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [isDemoMode, fetchProfile]); // demoProfile intentionally excluded — it is not a stable reference

  const signIn = async (email: string, password: string): Promise<{ error: Error | null }> => {
    if (isDemoMode) {
      setDemoProfile(prev => ({ ...prev, email: email.trim() }));
      return { error: null };
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    return { error: error as Error | null };
  };

  const signUp = async (
    email: string,
    password: string,
    fullName: string,
    role: SignupRole,
  ): Promise<{ error: Error | null }> => {
    // Hard guard — never let 'admin' (or any other value) reach the wire.
    // The DB trigger also sanitises this, but rejecting client-side gives
    // a clearer error and avoids silent role coercion.
    const safeRole: SignupRole = role === 'business_owner' ? 'business_owner' : 'customer';

    if (isDemoMode) {
      setDemoProfile({ ...DEMO_PROFILE, full_name: fullName.trim(), role: safeRole, email: email.trim() });
      return { error: null };
    }

    // Pass full_name and role as metadata so the handle_new_user() trigger
    // can create the profile row. Do NOT manually insert — that causes a
    // duplicate-key conflict with the trigger.
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: fullName.trim(),
          role: safeRole,
        },
      },
    });

    return { error: error as Error | null };
  };

  const signOut = async () => {
    if (isDemoMode) {
      setDemoProfile(DEMO_PROFILE);
      return;
    }
    // Remove push token before signing out so this device stops receiving notifications
    if (user) await unregisterPushToken(user.id).catch(() => {});
    // Clear profile immediately for instant UI feedback
    setProfile(null);
    await supabase.auth.signOut();
  };

  const updateProfile = async (updates: Partial<Profile>): Promise<{ error: Error | null }> => {
    if (isDemoMode) {
      setDemoProfile(prev => ({ ...prev, ...updates }));
      return { error: null };
    }
    if (!user) return { error: new Error('Not authenticated') };

    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', user.id)
      .select()
      .single();

    if (!error && data) setProfile(data as Profile);
    return { error: error as Error | null };
  };

  const setDemoRole = (role: UserRole) => {
    setDemoProfile(prev => ({ ...prev, role }));
  };

  const activeProfile = isDemoMode ? demoProfile : profile;

  // In demo mode the DB doesn't exist, so trust the local demo role.
  // In production: require BOTH email allowlist AND DB role='admin'.
  const isAdmin = isDemoMode
    ? activeProfile?.role === 'admin'
    : activeProfile?.role === 'admin' && isAdminEmail(user?.email);

  return (
    <AuthContext.Provider value={{
      user,
      session,
      profile: activeProfile,
      role: activeProfile?.role ?? 'customer',
      isAdmin,
      isLoading,
      isDemoMode,
      signIn,
      signUp,
      signOut,
      updateProfile,
      refreshProfile,
      setDemoRole,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
