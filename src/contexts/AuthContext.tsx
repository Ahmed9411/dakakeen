import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { Profile, UserRole } from '../types';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  role: UserRole;
  isLoading: boolean;
  isDemoMode: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string, fullName: string, role: UserRole) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  updateProfile: (updates: Partial<Profile>) => Promise<void>;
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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [demoProfile, setDemoProfile] = useState<Profile>(DEMO_PROFILE);
  const isDemoMode = !isSupabaseConfigured;

  const fetchProfile = useCallback(async (userId: string) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();
    if (!error && data) setProfile(data as Profile);
  }, []);

  useEffect(() => {
    if (isDemoMode) {
      setProfile(demoProfile);
      setIsLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) fetchProfile(session.user.id);
      setIsLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchProfile(session.user.id);
      } else {
        setProfile(null);
      }
    });

    return () => subscription.unsubscribe();
  }, [isDemoMode, demoProfile, fetchProfile]);

  const signIn = async (email: string, password: string) => {
    if (isDemoMode) {
      setDemoProfile(prev => ({ ...prev, email }));
      return { error: null };
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error };
  };

  const signUp = async (email: string, password: string, fullName: string, role: UserRole) => {
    if (isDemoMode) {
      setDemoProfile({ ...DEMO_PROFILE, full_name: fullName, role, email });
      return { error: null };
    }
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (!error && data.user) {
      await supabase.from('profiles').insert({
        id: data.user.id,
        full_name: fullName,
        role,
        email,
      });
    }
    return { error };
  };

  const signOut = async () => {
    if (isDemoMode) {
      setDemoProfile(DEMO_PROFILE);
      return;
    }
    await supabase.auth.signOut();
  };

  const updateProfile = async (updates: Partial<Profile>) => {
    if (isDemoMode) {
      setDemoProfile(prev => ({ ...prev, ...updates }));
      return;
    }
    if (!user) return;
    const { data } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', user.id)
      .select()
      .single();
    if (data) setProfile(data as Profile);
  };

  const setDemoRole = (role: UserRole) => {
    setDemoProfile(prev => ({ ...prev, role }));
  };

  const activeProfile = isDemoMode ? demoProfile : profile;

  return (
    <AuthContext.Provider value={{
      user,
      session,
      profile: activeProfile,
      role: activeProfile?.role ?? 'customer',
      isLoading,
      isDemoMode,
      signIn,
      signUp,
      signOut,
      updateProfile,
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
