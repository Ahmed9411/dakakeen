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
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { useAuth } from '../../src/contexts/AuthContext';
import { Input } from '../../src/components/ui/Input';
import { Button } from '../../src/components/ui/Button';
import type { UserRole } from '../../src/types';

export default function SignupScreen() {
  const { signUp } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('customer');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSignUp = async () => {
    if (!fullName || !email || !password) {
      setError('Please fill in all fields');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    setLoading(true);
    setError('');
    const { error: authError } = await signUp(email, password, fullName, role);
    setLoading(false);
    if (authError) {
      setError(authError.message);
    } else {
      router.replace('/(tabs)');
    }
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SafeAreaView style={styles.root} edges={['top']}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
              <Ionicons name="arrow-back" size={22} color={colors.text} />
            </TouchableOpacity>
            <View style={styles.headerText}>
              <Text style={styles.title}>Create Account</Text>
              <Text style={styles.subtitle}>Join the Sudanese business community</Text>
            </View>
          </View>

          <View style={styles.card}>
            {error ? (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle-outline" size={16} color={colors.error} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <Input
              label="Full Name"
              value={fullName}
              onChangeText={setFullName}
              placeholder="Ahmed Hassan"
              leftIcon="person-outline"
              autoCapitalize="words"
            />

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
              placeholder="Min. 6 characters"
              isPassword
              leftIcon="lock-closed-outline"
            />

            {/* Role selection */}
            <View style={styles.roleSection}>
              <Text style={styles.roleLabel}>I am a...</Text>
              <View style={styles.roleOptions}>
                {([
                  { value: 'customer', label: 'Customer', emoji: '👤', desc: 'Browse & discover businesses' },
                  { value: 'business_owner', label: 'Business Owner', emoji: '🏪', desc: 'List & manage my shop' },
                ] as const).map(opt => (
                  <TouchableOpacity
                    key={opt.value}
                    style={[styles.roleOption, role === opt.value && styles.roleOptionActive]}
                    onPress={() => setRole(opt.value)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.roleEmoji}>{opt.emoji}</Text>
                    <View style={styles.roleText}>
                      <Text style={[styles.roleTitle, role === opt.value && styles.roleTitleActive]}>
                        {opt.label}
                      </Text>
                      <Text style={styles.roleDesc}>{opt.desc}</Text>
                    </View>
                    <View style={[styles.roleRadio, role === opt.value && styles.roleRadioActive]}>
                      {role === opt.value && <View style={styles.roleRadioInner} />}
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <Text style={styles.terms}>
              By creating an account, you agree to our{' '}
              <Text style={styles.termsLink}>Terms of Service</Text>
              {' '}and{' '}
              <Text style={styles.termsLink}>Privacy Policy</Text>.
            </Text>

            <Button
              title="Create Account"
              onPress={handleSignUp}
              loading={loading}
              fullWidth
              size="lg"
            />
          </View>

          <View style={styles.loginRow}>
            <Text style={styles.loginText}>Already have an account?</Text>
            <TouchableOpacity onPress={() => router.push('/(auth)/login')}>
              <Text style={styles.loginLink}>Sign In</Text>
            </TouchableOpacity>
          </View>

          <View style={{ height: 40 }} />
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1 },
  header: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.xl, gap: spacing.lg },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { gap: 4 },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted },
  card: {
    marginHorizontal: spacing.xl,
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.xxl,
    padding: spacing.xxl,
    gap: spacing.lg,
    ...shadows.md,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.errorLight,
    padding: spacing.md,
    borderRadius: borderRadius.md,
  },
  errorText: { flex: 1, fontSize: 13, color: colors.error },
  roleSection: { gap: spacing.md },
  roleLabel: { ...typography.label, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.8 },
  roleOptions: { gap: spacing.sm },
  roleOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  roleOptionActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  roleEmoji: { fontSize: 24 },
  roleText: { flex: 1, gap: 2 },
  roleTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  roleTitleActive: { color: colors.primary },
  roleDesc: { fontSize: 12, color: colors.textMuted },
  roleRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleRadioActive: { borderColor: colors.primary },
  roleRadioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  terms: { fontSize: 12, color: colors.textMuted, lineHeight: 18, textAlign: 'center' },
  termsLink: { color: colors.primary, fontWeight: '600' },
  loginRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.xl,
  },
  loginText: { fontSize: 14, color: colors.textSecondary },
  loginLink: { fontSize: 14, fontWeight: '700', color: colors.primary },
});
