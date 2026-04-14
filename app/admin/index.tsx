import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { MOCK_BUSINESSES, MOCK_PRODUCTS } from '../../src/data/mockData';
import { useAuth } from '../../src/contexts/AuthContext';

type AdminTab = 'overview' | 'businesses' | 'reports';

export default function AdminDashboard() {
  const { profile } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');

  const pendingBusinesses = MOCK_BUSINESSES.filter(b => !b.is_approved);
  const approvedBusinesses = MOCK_BUSINESSES.filter(b => b.is_approved);
  const featuredBusinesses = MOCK_BUSINESSES.filter(b => b.is_featured);

  const stats = [
    { icon: '🏪', value: MOCK_BUSINESSES.length.toString(), label: 'Total Shops', color: colors.primary },
    { icon: '✅', value: approvedBusinesses.length.toString(), label: 'Approved', color: colors.success },
    { icon: '⏳', value: pendingBusinesses.length.toString(), label: 'Pending', color: colors.warning },
    { icon: '📦', value: MOCK_PRODUCTS.length.toString(), label: 'Products', color: colors.info },
  ];

  return (
    <SafeAreaView style={styles.root} edges={['bottom']}>
      {/* Header */}
      <LinearGradient
        colors={[colors.primaryDark, colors.primary]}
        style={styles.header}
      >
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.white} />
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>Admin Dashboard</Text>
          <Text style={styles.headerSubtitle}>Welcome, {profile?.full_name}</Text>
        </View>
        <View style={styles.adminBadge}>
          <Ionicons name="shield-checkmark" size={18} color={colors.white} />
        </View>
      </LinearGradient>

      {/* Stats */}
      <View style={styles.statsGrid}>
        {stats.map(stat => (
          <View key={stat.label} style={styles.statCard}>
            <Text style={styles.statEmoji}>{stat.icon}</Text>
            <Text style={[styles.statValue, { color: stat.color }]}>{stat.value}</Text>
            <Text style={styles.statLabel}>{stat.label}</Text>
          </View>
        ))}
      </View>

      {/* Tabs */}
      <View style={styles.tabs}>
        {(['overview', 'businesses', 'reports'] as AdminTab[]).map(tab => (
          <TouchableOpacity
            key={tab}
            style={[styles.tab, activeTab === tab && styles.tabActive]}
            onPress={() => setActiveTab(tab)}
          >
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Content */}
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        {activeTab === 'overview' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Quick Actions</Text>
            {[
              { icon: 'checkmark-circle-outline', label: 'Approve Pending Businesses', count: pendingBusinesses.length, color: colors.warning },
              { icon: 'star-outline', label: 'Manage Featured Listings', count: featuredBusinesses.length, color: colors.accent },
              { icon: 'flag-outline', label: 'Review Reports', count: 0, color: colors.error },
              { icon: 'people-outline', label: 'Manage Users', count: 0, color: colors.info },
            ].map(action => (
              <TouchableOpacity key={action.label} style={styles.actionCard} activeOpacity={0.8}>
                <View style={[styles.actionIcon, { backgroundColor: `${action.color}15` }]}>
                  <Ionicons name={action.icon as any} size={22} color={action.color} />
                </View>
                <Text style={styles.actionLabel}>{action.label}</Text>
                {action.count > 0 && (
                  <View style={[styles.actionBadge, { backgroundColor: action.color }]}>
                    <Text style={styles.actionBadgeText}>{action.count}</Text>
                  </View>
                )}
                <Ionicons name="chevron-forward" size={16} color={colors.border} />
              </TouchableOpacity>
            ))}
          </View>
        )}

        {activeTab === 'businesses' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>All Businesses ({MOCK_BUSINESSES.length})</Text>
            {MOCK_BUSINESSES.map(biz => (
              <View key={biz.id} style={styles.bizCard}>
                <View style={styles.bizInfo}>
                  <Text style={styles.bizName} numberOfLines={1}>{biz.shop_name}</Text>
                  <Text style={styles.bizMeta}>{biz.city}, {biz.country}</Text>
                </View>
                <View style={styles.bizActions}>
                  <View style={[
                    styles.statusBadge,
                    { backgroundColor: biz.is_approved ? colors.successLight : colors.warningLight },
                  ]}>
                    <Text style={[
                      styles.statusText,
                      { color: biz.is_approved ? colors.success : colors.warning },
                    ]}>
                      {biz.is_approved ? 'Approved' : 'Pending'}
                    </Text>
                  </View>
                  {biz.is_featured && (
                    <View style={styles.featuredBadge}>
                      <Text style={styles.featuredText}>Featured</Text>
                    </View>
                  )}
                </View>
              </View>
            ))}
          </View>
        )}

        {activeTab === 'reports' && (
          <View style={styles.emptySection}>
            <Ionicons name="flag-outline" size={48} color={colors.border} />
            <Text style={styles.emptyTitle}>No Reports</Text>
            <Text style={styles.emptySubtitle}>
              User reports will appear here once the app is connected to Supabase.
            </Text>
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
  },
  backBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center', justifyContent: 'center',
  },
  headerText: { flex: 1 },
  headerTitle: { fontSize: 18, fontWeight: '800', color: colors.white },
  headerSubtitle: { fontSize: 12, color: 'rgba(255,255,255,0.75)' },
  adminBadge: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center', justifyContent: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    gap: spacing.sm,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    alignItems: 'center',
    gap: 3,
    ...shadows.sm,
  },
  statEmoji: { fontSize: 20 },
  statValue: { fontSize: 18, fontWeight: '800' },
  statLabel: { fontSize: 10, color: colors.textMuted, textAlign: 'center', fontWeight: '600' },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: spacing.xl,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: 4,
    marginBottom: spacing.lg,
  },
  tab: {
    flex: 1, paddingVertical: 8, borderRadius: borderRadius.md, alignItems: 'center',
  },
  tabActive: { backgroundColor: colors.surfaceElevated, ...shadows.sm },
  tabText: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  tabTextActive: { color: colors.primary },
  scroll: { flex: 1 },
  section: { paddingHorizontal: spacing.xl, gap: spacing.md },
  sectionTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.sm },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    ...shadows.sm,
  },
  actionIcon: {
    width: 44, height: 44, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center',
  },
  actionLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.text },
  actionBadge: {
    paddingHorizontal: spacing.sm, paddingVertical: 2,
    borderRadius: borderRadius.full,
    minWidth: 24, alignItems: 'center',
  },
  actionBadgeText: { fontSize: 11, fontWeight: '800', color: colors.white },
  bizCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.sm,
  },
  bizInfo: { flex: 1, gap: 3 },
  bizName: { fontSize: 14, fontWeight: '600', color: colors.text },
  bizMeta: { fontSize: 12, color: colors.textMuted },
  bizActions: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center' },
  statusBadge: {
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: borderRadius.full,
  },
  statusText: { fontSize: 10, fontWeight: '700' },
  featuredBadge: {
    backgroundColor: colors.accentLight,
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: borderRadius.full,
  },
  featuredText: { fontSize: 10, fontWeight: '700', color: colors.accent },
  emptySection: {
    alignItems: 'center', justifyContent: 'center',
    padding: spacing.xxxl, gap: spacing.lg, marginTop: spacing.xxxl,
  },
  emptyTitle: { ...typography.h3, color: colors.text },
  emptySubtitle: { ...typography.body, color: colors.textMuted, textAlign: 'center', lineHeight: 22 },
});
