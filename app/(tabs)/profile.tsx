import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { useAuth } from '../../src/contexts/AuthContext';
import { Badge } from '../../src/components/ui/Badge';

interface MenuItem {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  badge?: string;
  destructive?: boolean;
}

export default function ProfileScreen() {
  const { profile, role, isDemoMode, signOut, setDemoRole } = useAuth();

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/(auth)/login');
        },
      },
    ]);
  };

  const customerMenuItems: MenuItem[] = [
    { icon: 'heart-outline', label: 'My Favorites', onPress: () => router.push('/(tabs)/favorites') },
    { icon: 'time-outline', label: 'Recent Views', onPress: () => {} },
    { icon: 'notifications-outline', label: 'Notifications', onPress: () => {} },
    { icon: 'language-outline', label: 'Language', onPress: () => {} },
  ];

  const businessMenuItems: MenuItem[] = [
    { icon: 'storefront-outline', label: 'My Business', onPress: () => router.push('/business/dashboard') },
    { icon: 'add-circle-outline', label: 'Add Product', onPress: () => router.push('/business/add-product') },
    { icon: 'bar-chart-outline', label: 'Analytics', onPress: () => {} },
    { icon: 'cash-outline', label: 'Subscription', onPress: () => {} },
  ];

  const generalMenuItems: MenuItem[] = [
    { icon: 'person-outline', label: 'Edit Profile', onPress: () => {} },
    { icon: 'shield-checkmark-outline', label: 'Privacy & Security', onPress: () => {} },
    { icon: 'help-circle-outline', label: 'Help & Support', onPress: () => {} },
    { icon: 'information-circle-outline', label: 'About Dakakeen', onPress: () => {} },
    { icon: 'log-out-outline', label: 'Sign Out', onPress: handleSignOut, destructive: true },
  ];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Profile header */}
        <LinearGradient
          colors={[colors.primaryDark, colors.primary]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.profileHeader}
        >
          <View style={styles.avatarWrapper}>
            {profile?.avatar_url ? (
              <Image source={{ uri: profile.avatar_url }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarInitials}>
                  {profile?.full_name?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() ?? 'U'}
                </Text>
              </View>
            )}
            <TouchableOpacity style={styles.avatarEdit}>
              <Ionicons name="camera" size={14} color={colors.white} />
            </TouchableOpacity>
          </View>
          <Text style={styles.profileName}>{profile?.full_name ?? 'Guest User'}</Text>
          <Text style={styles.profileEmail}>{profile?.email ?? ''}</Text>
          <View style={styles.profileBadges}>
            <Badge
              label={role === 'business_owner' ? '🏪 Business Owner' : role === 'admin' ? '👑 Admin' : '👤 Customer'}
              variant={role === 'business_owner' ? 'warning' : role === 'admin' ? 'error' : 'neutral'}
            />
            {isDemoMode && <Badge label="Demo Mode" variant="info" />}
          </View>
        </LinearGradient>

        {/* Demo role switcher */}
        {isDemoMode && (
          <View style={styles.demoSection}>
            <Text style={styles.demoTitle}>Switch Demo Role</Text>
            <View style={styles.demoRoles}>
              {(['customer', 'business_owner', 'admin'] as const).map(r => (
                <TouchableOpacity
                  key={r}
                  style={[styles.demoRoleBtn, role === r && styles.demoRoleBtnActive]}
                  onPress={() => setDemoRole(r)}
                >
                  <Text style={[styles.demoRoleText, role === r && styles.demoRoleTextActive]}>
                    {r === 'business_owner' ? 'Business' : r.charAt(0).toUpperCase() + r.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* Stats */}
        <View style={styles.stats}>
          {[
            { value: '4', label: 'Saved Shops', icon: '🏪' },
            { value: '3', label: 'Saved Items', icon: '🛍️' },
            { value: '12', label: 'Reviews', icon: '⭐' },
          ].map(stat => (
            <View key={stat.label} style={styles.stat}>
              <Text style={styles.statEmoji}>{stat.icon}</Text>
              <Text style={styles.statValue}>{stat.value}</Text>
              <Text style={styles.statLabel}>{stat.label}</Text>
            </View>
          ))}
        </View>

        {/* Business owner section */}
        {role === 'business_owner' && (
          <MenuSection title="My Business" items={businessMenuItems} />
        )}

        {/* Admin section */}
        {role === 'admin' && (
          <MenuSection
            title="Admin"
            items={[
              { icon: 'shield-outline', label: 'Admin Dashboard', onPress: () => router.push('/admin/index') },
            ]}
          />
        )}

        {/* Customer section */}
        <MenuSection title="My Account" items={customerMenuItems} />
        <MenuSection title="Settings" items={generalMenuItems} />

        {/* App version */}
        <Text style={styles.version}>Dakakeen v1.0.0 · Made with ❤️ for the Sudanese diaspora</Text>
        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function MenuSection({ title, items }: { title: string; items: MenuItem[] }) {
  return (
    <View style={menuStyles.section}>
      <Text style={menuStyles.sectionTitle}>{title}</Text>
      <View style={menuStyles.card}>
        {items.map((item, i) => (
          <React.Fragment key={item.label}>
            <TouchableOpacity style={menuStyles.item} onPress={item.onPress} activeOpacity={0.7}>
              <View style={[menuStyles.iconBox, item.destructive && menuStyles.iconBoxDanger]}>
                <Ionicons
                  name={item.icon}
                  size={18}
                  color={item.destructive ? colors.error : colors.primary}
                />
              </View>
              <Text style={[menuStyles.label, item.destructive && menuStyles.labelDanger]}>
                {item.label}
              </Text>
              {item.badge && (
                <View style={menuStyles.badge}>
                  <Text style={menuStyles.badgeText}>{item.badge}</Text>
                </View>
              )}
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>
            {i < items.length - 1 && <View style={menuStyles.divider} />}
          </React.Fragment>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  profileHeader: {
    alignItems: 'center',
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  avatarWrapper: { position: 'relative', marginBottom: spacing.xs },
  avatar: { width: 88, height: 88, borderRadius: 44, borderWidth: 3, borderColor: 'rgba(255,255,255,0.4)' },
  avatarPlaceholder: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: { fontSize: 30, fontWeight: '700', color: colors.white },
  avatarEdit: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileName: { fontSize: 22, fontWeight: '800', color: colors.white },
  profileEmail: { fontSize: 13, color: 'rgba(255,255,255,0.75)' },
  profileBadges: { flexDirection: 'row', gap: spacing.sm },
  demoSection: {
    marginHorizontal: spacing.xl,
    marginTop: spacing.xl,
    backgroundColor: colors.infoLight,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  demoTitle: { fontSize: 13, fontWeight: '700', color: colors.info },
  demoRoles: { flexDirection: 'row', gap: spacing.sm },
  demoRoleBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  demoRoleBtnActive: { backgroundColor: colors.info, borderColor: colors.info },
  demoRoleText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  demoRoleTextActive: { color: colors.white },
  stats: {
    flexDirection: 'row',
    marginHorizontal: spacing.xl,
    marginTop: spacing.xl,
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    ...shadows.sm,
  },
  stat: { flex: 1, alignItems: 'center', paddingVertical: spacing.lg, gap: 4 },
  statEmoji: { fontSize: 22 },
  statValue: { fontSize: 18, fontWeight: '800', color: colors.text },
  statLabel: { fontSize: 11, color: colors.textMuted, fontWeight: '500' },
  version: { textAlign: 'center', fontSize: 12, color: colors.textMuted, marginTop: spacing.xxl },
});

const menuStyles = StyleSheet.create({
  section: { marginHorizontal: spacing.xl, marginTop: spacing.xl, gap: spacing.sm },
  sectionTitle: { ...typography.label, color: colors.textMuted, paddingLeft: spacing.xs },
  card: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    ...shadows.sm,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxDanger: { backgroundColor: colors.errorLight },
  label: { flex: 1, fontSize: 15, fontWeight: '500', color: colors.text },
  labelDanger: { color: colors.error },
  badge: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: borderRadius.full,
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: colors.white },
  divider: { height: 1, backgroundColor: colors.borderLight, marginLeft: spacing.lg + 36 + spacing.md },
});
