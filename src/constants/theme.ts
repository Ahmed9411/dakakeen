// ── Color palette — clean, modern, IKEA-inspired ─────────────────────────────
export const colors = {
  // Brand — dark forest green
  primary: '#1C4532',
  primaryDark: '#133221',
  primaryLight: '#E8F5EE',
  primaryMid: '#2D6A4F',

  // Accents
  secondary: '#6B9E7B',
  secondaryLight: '#F0F7F3',
  accent: '#F4B942',
  accentLight: '#FEF8E7',
  gold: '#F4B942',

  // Backgrounds
  background: '#FFFFFF',
  surface: '#F5F5F5',
  surfaceElevated: '#FFFFFF',
  surfaceDark: '#EEEEEE',

  // Borders
  border: '#E5E5E5',
  borderLight: '#F0F0F0',
  divider: '#EBEBEB',

  // Text
  text: '#111111',
  textSecondary: '#444444',
  textMuted: '#888888',
  textInverse: '#FFFFFF',

  // Functional
  success: '#1C4532',
  successLight: '#E8F5EE',
  error: '#D32F2F',
  errorLight: '#FFEBEE',
  warning: '#F59E0B',
  warningLight: '#FEF3C7',
  info: '#1565C0',
  infoLight: '#E3F2FD',

  // Special
  whatsapp: '#25D366',
  whatsappDark: '#128C7E',
  verified: '#1C4532',

  // Neutrals
  white: '#FFFFFF',
  black: '#111111',
  overlay: 'rgba(0,0,0,0.45)',
  overlayLight: 'rgba(0,0,0,0.15)',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  section: 40,
};

export const borderRadius = {
  xs: 4,
  sm: 8,
  md: 10,
  lg: 14,
  xl: 18,
  xxl: 24,
  full: 9999,
};

export const typography = {
  h1: { fontSize: 26, fontWeight: '700' as const, letterSpacing: -0.5, lineHeight: 34 },
  h2: { fontSize: 20, fontWeight: '700' as const, letterSpacing: -0.3, lineHeight: 28 },
  h3: { fontSize: 17, fontWeight: '600' as const, lineHeight: 24 },
  h4: { fontSize: 15, fontWeight: '600' as const, lineHeight: 22 },
  body: { fontSize: 14, fontWeight: '400' as const, lineHeight: 21 },
  bodyLarge: { fontSize: 16, fontWeight: '400' as const, lineHeight: 24 },
  bodySmall: { fontSize: 13, fontWeight: '400' as const, lineHeight: 19 },
  caption: { fontSize: 12, fontWeight: '400' as const, lineHeight: 17 },
  label: { fontSize: 11, fontWeight: '600' as const, letterSpacing: 0.4, lineHeight: 16 },
  labelLarge: { fontSize: 13, fontWeight: '600' as const, letterSpacing: 0.2, lineHeight: 19 },
};

export const shadows = {
  sm: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  md: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  lg: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.10,
    shadowRadius: 14,
    elevation: 8,
  },
  xl: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 12,
  },
};
