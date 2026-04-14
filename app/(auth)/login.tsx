import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { useAuth } from '../../src/contexts/AuthContext';
import { Input } from '../../src/components/ui/Input';
import { Button } from '../../src/components/ui/Button';

export default function LoginScreen() {
  const { signIn, isDemoMode } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async () => {
    if (!email || !password) {
      setError('Please fill in all fields');
      return;
    }
    setLoading(true);
    setError('');
    const { error: authError } = await signIn(email, password);
    setLoading(false);
    if (authError) {
      setError(authError.message);
    } else {
      router.replace('/(tabs)');
    }
  };

  const handleDemoLogin = async () => {
    setLoading(true);
    await signIn('demo@dakakeen.com', 'demo');
    setLoading(false);
    router.replace('/(tabs)');
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Header */}
        <LinearGradient
          colors={[colors.primaryDark, colors.primary]}
          style={styles.header}
        >
          <SafeAreaView edges={['top']}>
            <View style={styles.headerContent}>
              <View style={styles.logoIcon}>
                <Text style={styles.logoEmoji}>🏪</Text>
              </View>
              <Text style={styles.logoAr}>دكاكين</Text>
              <Text style={styles.logoEn}>DAKAKEEN</Text>
              <Text style={styles.tagline}>Sudanese Businesses Worldwide</Text>
            </View>
          </SafeAreaView>
        </LinearGradient>

        {/* Form card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Welcome Back</Text>
          <Text style={styles.cardSubtitle}>Sign in to discover Sudanese businesses near you</Text>

          {error ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle-outline" size={16} color={colors.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {isDemoMode && (
            <View style={styles.demoBanner}>
              <Ionicons name="information-circle-outline" size={16} color={colors.info} />
              <Text style={styles.demoText}>
                Demo mode active. Use any credentials or tap "Continue as Demo".
              </Text>
            </View>
          )}

          <Input
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="your@email.com"
            keyboardType="email-address"
            autoCapitalize="none"
            leftIcon="mail-outline"
          />

          <Input
            label="Password"
            value={password}
            onChangeText={setPassword}
            placeholder="Your password"
            isPassword
            leftIcon="lock-closed-outline"
          />

          <TouchableOpacity style={styles.forgotBtn}>
            <Text style={styles.forgotText}>Forgot password?</Text>
          </TouchableOpacity>

          <Button
            title="Sign In"
            onPress={handleLogin}
            loading={loading}
            fullWidth
            size="lg"
          />

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          {isDemoMode && (
            <Button
              title="Continue as Demo"
              variant="outline"
              onPress={handleDemoLogin}
              fullWidth
              size="lg"
              icon={<Ionicons name="flash-outline" size={18} color={colors.primary} />}
            />
          )}

          <TouchableOpacity style={styles.socialBtn}>
            <Text style={styles.socialIcon}>🔍</Text>
            <Text style={styles.socialText}>Continue with Google</Text>
          </TouchableOpacity>
        </View>

        {/* Sign up link */}
        <View style={styles.signupRow}>
          <Text style={styles.signupText}>Don't have an account?</Text>
          <TouchableOpacity onPress={() => router.push('/(auth)/signup')}>
            <Text style={styles.signupLink}>Sign Up</Text>
          </TouchableOpacity>
        </View>

        {/* Skip */}
        <TouchableOpacity onPress={() => router.replace('/(tabs)')} style={styles.skipBtn}>
          <Text style={styles.skipText}>Browse without account →</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1 },
  header: { paddingBottom: 48 },
  headerContent: { alignItems: 'center', paddingTop: 48, gap: spacing.sm },
  logoIcon: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoEmoji: { fontSize: 36 },
  logoAr: { fontSize: 32, fontWeight: '900', color: colors.white, letterSpacing: 2 },
  logoEn: { fontSize: 12, color: 'rgba(255,255,255,0.75)', fontWeight: '700', letterSpacing: 5 },
  tagline: { fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: spacing.xs },
  card: {
    margin: spacing.xl,
    marginTop: -24,
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.xxl,
    padding: spacing.xxl,
    gap: spacing.lg,
    ...shadows.lg,
  },
  cardTitle: { ...typography.h2, color: colors.text },
  cardSubtitle: { ...typography.body, color: colors.textMuted, marginTop: -spacing.sm },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.errorLight,
    padding: spacing.md,
    borderRadius: borderRadius.md,
  },
  errorText: { flex: 1, fontSize: 13, color: colors.error },
  demoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.infoLight,
    padding: spacing.md,
    borderRadius: borderRadius.md,
  },
  demoText: { flex: 1, fontSize: 13, color: colors.info, lineHeight: 18 },
  forgotBtn: { alignSelf: 'flex-end', marginTop: -spacing.sm },
  forgotText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  divider: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { fontSize: 13, color: colors.textMuted, fontWeight: '500' },
  socialBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: 14,
    borderRadius: borderRadius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  socialIcon: { fontSize: 18 },
  socialText: { fontSize: 15, fontWeight: '600', color: colors.text },
  signupRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  signupText: { fontSize: 14, color: colors.textSecondary },
  signupLink: { fontSize: 14, fontWeight: '700', color: colors.primary },
  skipBtn: { alignItems: 'center', marginTop: spacing.lg },
  skipText: { fontSize: 13, color: colors.textMuted },
});
