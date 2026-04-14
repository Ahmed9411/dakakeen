import React from 'react';
import { View, Text, StyleSheet, type ViewStyle } from 'react-native';
import { colors, borderRadius, spacing, typography } from '../../constants/theme';

type BadgeVariant = 'primary' | 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'verified';

interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  style?: ViewStyle;
  dot?: boolean;
}

const variantStyles: Record<BadgeVariant, { bg: string; text: string }> = {
  primary: { bg: colors.primaryLight, text: colors.primary },
  success: { bg: colors.successLight, text: colors.success },
  warning: { bg: colors.warningLight, text: colors.warning },
  error: { bg: colors.errorLight, text: colors.error },
  info: { bg: colors.infoLight, text: colors.info },
  neutral: { bg: colors.surface, text: colors.textSecondary },
  verified: { bg: '#EFF6FF', text: colors.verified },
};

export function Badge({ label, variant = 'neutral', size = 'sm', style, dot }: BadgeProps) {
  const vs = variantStyles[variant];
  return (
    <View style={[styles.base, styles[size], { backgroundColor: vs.bg }, style]}>
      {dot && <View style={[styles.dot, { backgroundColor: vs.text }]} />}
      <Text style={[styles.text, size === 'sm' ? styles.textSm : styles.textMd, { color: vs.text }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: borderRadius.full,
    gap: 4,
    alignSelf: 'flex-start',
  },
  sm: { paddingHorizontal: spacing.sm, paddingVertical: 3 },
  md: { paddingHorizontal: spacing.md, paddingVertical: 5 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  text: { fontWeight: '600' },
  textSm: { fontSize: 11 },
  textMd: { fontSize: 12 },
});
