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
  ActivityIndicator,
  ImageBackground,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAuth } from '../../src/contexts/AuthContext';

// ── Local dark auth palette ─────────────────────────────────────────────────
const auth = {
  bg: '#070A12',
  bgSoft: '#0E1320',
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
  info: '#7AA2FF',
  infoBg: 'rgba(122,162,255,0.10)',
};

export default function LoginScreen() {
  const { signIn, isDemoMode } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please fill in all fields');
      return;
    }
    if (!/\S+@\S+\.\S+/.test(trimmedEmail)) {
      setError('Please enter a valid email address');
      return;
    }
    setLoading(true);
    setError('');
    const { error: authError } = await signIn(trimmedEmail, password);
    setLoading(false);
    if (authError) {
      if (authError.message.toLowerCase().includes('invalid login')) {
        setError('Incorrect email or password. Please try again.');
      } else if (authError.message.toLowerCase().includes('email not confirmed')) {
        setError('Please verify your email address before signing in.');
      } else {
        setError(authError.message);
      }
      return;
    }
    router.replace('/(tabs)');
  };

  const handleDemoLogin = async () => {
    setLoading(true);
    await signIn('demo@dakakeen.com', 'demo');
    setLoading(false);
    router.replace('/(tabs)');
  };

  return (
    <View style={styles.root}>
      {/* Top hero — cover photo with dark gradient overlay for legibility.
          The image lives at assets/cover.png. Overwrite that file (keep
          the same filename) to swap in a different cover — no code
          changes needed. */}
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

          <View style={styles.heroBadgeWrap}>
            <Text style={styles.sparkleTopRight}>✦</Text>
            <Text style={styles.sparkleBottomLeft}>✦</Text>
          </View>
        </SafeAreaView>
      </ImageBackground>

      {/* Bottom card */}
      <KeyboardAvoidingView
        style={styles.cardWrap}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.cardScroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.titleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>
                Login <Text style={styles.titleStar}>✦</Text>
              </Text>
              <Text style={styles.subtitle}>Welcome back to Dakakeen</Text>
            </View>
            <View style={styles.brandDot}>
              <Text style={styles.brandDotText}>دكاكين</Text>
            </View>
          </View>

          {error ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle-outline" size={16} color={auth.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {isDemoMode && !error && (
            <View style={styles.infoBanner}>
              <Ionicons name="information-circle-outline" size={16} color={auth.info} />
              <Text style={styles.infoText}>
                Demo mode — any credentials work, or tap “Continue as Demo”.
              </Text>
            </View>
          )}

          <View style={styles.field}>
            <Ionicons name="mail-outline" size={18} color={auth.muted} />
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="Email or phone"
              placeholderTextColor={auth.hint}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              style={styles.input}
            />
          </View>

          <View style={styles.field}>
            <Ionicons name="lock-closed-outline" size={18} color={auth.muted} />
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              placeholderTextColor={auth.hint}
              secureTextEntry={!showPwd}
              autoComplete="current-password"
              textContentType="password"
              style={styles.input}
            />
            <TouchableOpacity onPress={() => setShowPwd(v => !v)} hitSlop={8}>
              <Ionicons
                name={showPwd ? 'eye-off-outline' : 'eye-outline'}
                size={18}
                color={auth.muted}
              />
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.forgotBtn}>
            <Text style={styles.forgotText}>Forgot password?</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cta}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading
              ? <ActivityIndicator color={auth.text} />
              : <Text style={styles.ctaText}>Next</Text>}
          </TouchableOpacity>

          {isDemoMode && (
            <TouchableOpacity
              style={styles.ghostCta}
              onPress={handleDemoLogin}
              activeOpacity={0.85}
              disabled={loading}
            >
              <Ionicons name="flash-outline" size={16} color={auth.text} />
              <Text style={styles.ghostCtaText}>Continue as Demo</Text>
            </TouchableOpacity>
          )}

          <View style={styles.signupRow}>
            <Text style={styles.signupText}>Don’t have an account?</Text>
            <TouchableOpacity onPress={() => router.push('/(auth)/signup')}>
              <Text style={styles.signupLink}>Sign Up</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity onPress={() => router.replace('/(tabs)')} style={styles.skipBtn}>
            <Text style={styles.skipText}>Browse without account →</Text>
          </TouchableOpacity>

          <View style={{ height: 28 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: auth.bg },

  // ── Hero ────────────────────────────────────────────────────────────────────
  hero: { height: 320 },
  heroSafe: { flex: 1, paddingHorizontal: 20 },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: auth.strokeStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  heroBadgeWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  heroBadgeOuter: {
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255,255,255,0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBadgeInner: {
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1.2,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroEmoji: { fontSize: 64 },
  sparkleTopRight: {
    position: 'absolute',
    top: 28,
    right: 56,
    color: auth.text,
    fontSize: 20,
    opacity: 0.9,
  },
  sparkleBottomLeft: {
    position: 'absolute',
    bottom: 36,
    left: 60,
    color: auth.text,
    fontSize: 14,
    opacity: 0.7,
  },

  // ── Card ────────────────────────────────────────────────────────────────────
  cardWrap: {
    flex: 1,
    backgroundColor: auth.card,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    marginTop: -24,
    borderTopWidth: 1,
    borderColor: auth.stroke,
  },
  cardScroll: {
    padding: 24,
    paddingTop: 28,
    gap: 18,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { color: auth.text, fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
  titleStar: { color: auth.text, fontSize: 22 },
  subtitle: { color: auth.muted, fontSize: 13, marginTop: 4 },
  brandDot: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: auth.field,
    borderWidth: 1,
    borderColor: auth.stroke,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandDotText: { color: auth.text, fontSize: 11, fontWeight: '900', letterSpacing: 0.5 },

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
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: auth.infoBg,
    borderWidth: 1,
    borderColor: 'rgba(122,162,255,0.25)',
    padding: 12,
    borderRadius: 12,
  },
  infoText: { flex: 1, color: auth.info, fontSize: 13, lineHeight: 18 },

  // ── Inputs ──────────────────────────────────────────────────────────────────
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: auth.field,
    borderWidth: 1,
    borderColor: auth.stroke,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
  },
  input: { flex: 1, color: auth.text, fontSize: 15, paddingVertical: 0 },

  forgotBtn: { alignSelf: 'flex-end' },
  forgotText: { color: auth.primaryHi, fontSize: 13, fontWeight: '600' },

  // ── CTA ─────────────────────────────────────────────────────────────────────
  cta: {
    height: 54,
    borderRadius: 14,
    backgroundColor: auth.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  ctaText: { color: auth.text, fontSize: 16, fontWeight: '700', letterSpacing: 0.2 },
  ghostCta: {
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: auth.strokeStrong,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  ghostCtaText: { color: auth.text, fontSize: 14, fontWeight: '600' },

  signupRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 6,
  },
  signupText: { fontSize: 13, color: auth.muted },
  signupLink: { fontSize: 13, fontWeight: '700', color: auth.primaryHi },

  skipBtn: { alignItems: 'center', marginTop: 6 },
  skipText: { fontSize: 12, color: auth.hint },
});
