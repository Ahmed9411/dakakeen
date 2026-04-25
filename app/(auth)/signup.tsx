import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
  ImageBackground,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAuth, type SignupRole } from '../../src/contexts/AuthContext';

// ── Local dark auth palette (mirrors login.tsx) ─────────────────────────────
const auth = {
  bg: '#070A12',
  card: '#11131C',
  field: '#171A26',
  stroke: 'rgba(255,255,255,0.07)',
  strokeStrong: 'rgba(255,255,255,0.14)',
  text: '#FFFFFF',
  muted: 'rgba(255,255,255,0.55)',
  hint: 'rgba(255,255,255,0.40)',
  primary: '#3B6AFF',
  primaryHi: '#5B85FF',
  error: '#FF6B6B',
  errorBg: 'rgba(255,107,107,0.12)',
};

type SocialProvider = 'google' | 'facebook' | 'apple';

export default function SignupScreen() {
  const { signUp } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [accountType, setAccountType] = useState<SignupRole>('customer');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSignUp = async () => {
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName || !trimmedEmail || !password) {
      setError('Please fill in all fields');
      return;
    }
    if (!/\S+@\S+\.\S+/.test(trimmedEmail)) {
      setError('Please enter a valid email address');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    setLoading(true);
    setError('');
    // 'admin' is never selectable from the UI; the helper enforces this too.
    const safeRole: SignupRole = accountType === 'business_owner' ? 'business_owner' : 'customer';
    const { error: authError } = await signUp(trimmedEmail, password, trimmedName, safeRole);
    setLoading(false);
    if (authError) {
      const msg = authError.message.toLowerCase();
      if (msg.includes('already registered')) {
        setError('An account with this email already exists. Please sign in instead.');
      } else if (msg.includes('password')) {
        setError('Password is too weak. Use at least 6 characters.');
      } else {
        setError(authError.message);
      }
      return;
    }
    router.replace('/(tabs)');
  };

  const handleSocial = (provider: SocialProvider) => {
    const label = provider === 'google' ? 'Google' : provider === 'facebook' ? 'Facebook' : 'Apple';
    Alert.alert(
      `${label} Sign-Up`,
      `Sign-up with ${label} is coming soon. For now, please register with your email below.`,
    );
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Cover hero — same photo as login for consistent brand.
            Image lives at assets/cover.png — overwrite that file to swap. */}
        <ImageBackground
          source={require('../../assets/cover.png')}
          style={styles.hero}
          resizeMode="cover"
        >
          <LinearGradient
            colors={['rgba(7,10,18,0.35)', 'rgba(7,10,18,0.75)', '#070A12']}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={StyleSheet.absoluteFillObject}
          />
          <SafeAreaView edges={['top']} style={styles.heroSafe}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.75}>
              <Ionicons name="chevron-back" size={20} color={auth.text} />
            </TouchableOpacity>
          </SafeAreaView>
        </ImageBackground>

        <View style={styles.body}>
          {/* Title */}
          <Text style={styles.title}>Create an{'\n'}account</Text>
          <Text style={styles.subtitle}>Sign up with</Text>

          {/* Social pills */}
          <View style={styles.socialGroup}>
            <TouchableOpacity style={styles.socialBtn} onPress={() => handleSocial('google')} activeOpacity={0.85}>
              <View style={[styles.socialIcon, { backgroundColor: '#fff' }]}>
                <Text style={styles.googleG}>G</Text>
              </View>
              <Text style={styles.socialText}>Continue with Google</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.socialBtn} onPress={() => handleSocial('facebook')} activeOpacity={0.85}>
              <View style={[styles.socialIcon, { backgroundColor: '#1877F2' }]}>
                <Ionicons name="logo-facebook" size={18} color="#fff" />
              </View>
              <Text style={styles.socialText}>Continue with Facebook</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.socialBtn} onPress={() => handleSocial('apple')} activeOpacity={0.85}>
              <View style={[styles.socialIcon, { backgroundColor: '#fff' }]}>
                <Ionicons name="logo-apple" size={18} color="#000" />
              </View>
              <Text style={styles.socialText}>Continue with Apple</Text>
            </TouchableOpacity>
          </View>

          {error ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle-outline" size={16} color={auth.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {/* Inline labelled fields */}
          <View style={styles.formCard}>
            <FieldRow
              label="Full name"
              value={fullName}
              onChangeText={setFullName}
              placeholder="Ahmed Hassan"
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
            />
            <FieldRow
              label="Email"
              value={email}
              onChangeText={setEmail}
              placeholder="you@email.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
            />
            <FieldRow
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder="Min. 6 characters"
              secureTextEntry={!showPwd}
              autoComplete="new-password"
              textContentType="newPassword"
              rightAccessory={
                <TouchableOpacity onPress={() => setShowPwd(v => !v)} hitSlop={8}>
                  <Ionicons
                    name={showPwd ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={auth.muted}
                  />
                </TouchableOpacity>
              }
              isLast
            />
          </View>

          {/* Role selector — security-critical: 'admin' is NEVER an option. */}
          <Text style={styles.roleLabel}>I want to</Text>
          <View style={styles.roleRow}>
            <RoleCard
              icon="person-outline"
              title="Browse & Shop"
              hint="Save shops, leave reviews."
              active={accountType === 'customer'}
              onPress={() => setAccountType('customer')}
            />
            <RoleCard
              icon="storefront-outline"
              title="List My Business"
              hint="Open your free shop."
              active={accountType === 'business_owner'}
              onPress={() => setAccountType('business_owner')}
            />
          </View>

          {/* CTA */}
          <TouchableOpacity
            style={styles.cta}
            onPress={handleSignUp}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading
              ? <ActivityIndicator color={auth.text} />
              : <Text style={styles.ctaText}>Register</Text>}
          </TouchableOpacity>

          <View style={styles.signinRow}>
            <Text style={styles.signinText}>Already have an account?</Text>
            <TouchableOpacity onPress={() => router.replace('/(auth)/login')}>
              <Text style={styles.signinLink}>Sign In</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.terms}>
            By creating an account, you agree to our Terms of Service and Privacy Policy.
          </Text>

          <View style={{ height: 24 }} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ── Subcomponents ───────────────────────────────────────────────────────────

interface FieldRowProps extends React.ComponentProps<typeof TextInput> {
  label: string;
  rightAccessory?: React.ReactNode;
  isLast?: boolean;
}

function FieldRow({ label, rightAccessory, isLast, style, ...props }: FieldRowProps) {
  return (
    <View style={[styles.fieldRow, !isLast && styles.fieldRowDivider]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        {...props}
        placeholderTextColor={auth.hint}
        style={[styles.fieldInput, style]}
      />
      {rightAccessory}
    </View>
  );
}

function RoleCard({
  icon,
  title,
  hint,
  active,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  hint: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.roleCard, active && styles.roleCardActive]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <Ionicons name={icon} size={20} color={active ? auth.primaryHi : auth.muted} />
      <Text style={[styles.roleTitle, active && styles.roleTitleActive]}>{title}</Text>
      <Text style={styles.roleHint}>{hint}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: auth.bg },
  scroll: { paddingBottom: 24 },

  // ── Cover hero ──────────────────────────────────────────────────────────────
  hero: { height: 220, justifyContent: 'flex-start' },
  heroSafe: { flex: 1, paddingHorizontal: 20 },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: auth.strokeStrong,
    backgroundColor: 'rgba(0,0,0,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },

  // ── Form body — sits over the bottom of the hero with rounded top corners ──
  body: {
    padding: 24,
    paddingTop: 18,
    gap: 18,
    backgroundColor: auth.bg,
    marginTop: -24,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },

  title: {
    color: auth.text,
    fontSize: 34,
    fontWeight: '800',
    lineHeight: 40,
    letterSpacing: -0.5,
    marginTop: 4,
  },
  subtitle: { color: auth.muted, fontSize: 13, marginTop: -4 },

  // ── Social pills ────────────────────────────────────────────────────────────
  socialGroup: { gap: 10 },
  socialBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 52,
    paddingHorizontal: 18,
    backgroundColor: auth.field,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: auth.stroke,
  },
  socialIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleG: { fontSize: 14, fontWeight: '900', color: '#4285F4' },
  socialText: { color: auth.text, fontSize: 14, fontWeight: '600' },

  // ── Banners ─────────────────────────────────────────────────────────────────
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: auth.errorBg,
    borderWidth: 1,
    borderColor: 'rgba(255,107,107,0.25)',
    padding: 12,
    borderRadius: 12,
  },
  errorText: { flex: 1, color: auth.error, fontSize: 13 },

  // ── Form card ───────────────────────────────────────────────────────────────
  formCard: {
    backgroundColor: auth.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: auth.stroke,
    paddingHorizontal: 16,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
  },
  fieldRowDivider: { borderBottomWidth: 1, borderColor: auth.stroke },
  fieldLabel: {
    width: 84,
    color: auth.muted,
    fontSize: 13,
    fontWeight: '600',
  },
  fieldInput: {
    flex: 1,
    color: auth.text,
    fontSize: 15,
    paddingVertical: 12,
  },

  // ── Role selector ───────────────────────────────────────────────────────────
  roleLabel: {
    color: auth.muted,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 2,
  },
  roleRow: { flexDirection: 'row', gap: 10 },
  roleCard: {
    flex: 1,
    gap: 6,
    padding: 14,
    backgroundColor: auth.field,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: auth.stroke,
  },
  roleCardActive: {
    borderColor: auth.primary,
    backgroundColor: 'rgba(59,106,255,0.10)',
  },
  roleTitle: { color: auth.text, fontSize: 14, fontWeight: '700' },
  roleTitleActive: { color: auth.primaryHi },
  roleHint: { color: auth.hint, fontSize: 11, lineHeight: 16 },

  // ── CTA + footer ────────────────────────────────────────────────────────────
  cta: {
    height: 54,
    borderRadius: 14,
    backgroundColor: auth.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  ctaText: { color: auth.text, fontSize: 16, fontWeight: '700', letterSpacing: 0.2 },

  signinRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  signinText: { color: auth.muted, fontSize: 13 },
  signinLink: { color: auth.primaryHi, fontSize: 13, fontWeight: '700' },

  terms: {
    color: auth.hint,
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
});
