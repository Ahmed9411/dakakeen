import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { adminUpdateReport } from '../../src/services/api';
import { supabase } from '../../src/lib/supabase';
import { useAuth } from '../../src/contexts/AuthContext';
import type { Business, Product } from '../../src/types';

type AdminTab = 'overview' | 'businesses' | 'products' | 'reports';

interface AdminStats {
  totalBusinesses: number;
  totalProducts: number;
  totalUsers: number;
  pendingBusinesses: number;
  pendingProducts: number;
}

interface ReportRow {
  id: string;
  reason: string;
  status: string;
  created_at: string;
  profiles?: { full_name: string };
  businesses?: { shop_name: string };
}

export default function AdminDashboard() {
  const { profile, user, isLoading, isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Hard redirect for non-admins. The page never renders any admin
  // controls before this fires because the !isAdmin branch returns
  // an Access-Denied placeholder, but the redirect makes sure the
  // user can't sit on the route, deep-link to it, or refresh into it.
  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace('/(auth)/login');
      return;
    }
    if (!isAdmin) {
      router.replace('/(tabs)');
      return;
    }
    loadData();
  }, [isLoading, isAdmin, user]);

  const loadData = async () => {
    setLoading(true);
    const [bizRes, productsRes, reportsRes, totalUsers, pendingBiz, pendingProd] = await Promise.all([
      supabase.from('businesses').select('*').order('created_at', { ascending: false }),
      supabase
        .from('products')
        .select('*, product_images(url, sort_order), businesses(id, shop_name, city, country, logo_url, whatsapp)')
        .order('created_at', { ascending: false }),
      supabase.from('reports').select('*, profiles(full_name), businesses(shop_name)').order('created_at', { ascending: false }).limit(100),
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase.from('businesses').select('id', { count: 'exact', head: true }).eq('is_approved', false),
      supabase.from('products').select('id', { count: 'exact', head: true }).eq('is_approved', false),
    ]);
    setBusinesses((bizRes.data ?? []) as Business[]);
    const productsWithImages = (productsRes.data ?? []).map((row: any) => ({
      ...row,
      images: Array.isArray(row.product_images)
        ? row.product_images
            .sort((a: any, b: any) => a.sort_order - b.sort_order)
            .map((img: any) => img.url)
        : [],
      business: row.businesses ?? undefined,
    }));
    setProducts(productsWithImages as Product[]);
    setReports((reportsRes.data ?? []) as ReportRow[]);
    setStats({
      totalBusinesses: bizRes.data?.length ?? 0,
      totalProducts: productsRes.data?.length ?? 0,
      totalUsers: totalUsers.count ?? 0,
      pendingBusinesses: pendingBiz.count ?? 0,
      pendingProducts: pendingProd.count ?? 0,
    });
    setLoading(false);
  };

  const handleBizUpdate = async (
    biz: Business,
    field: 'is_approved' | 'is_featured' | 'is_verified',
    value: boolean,
  ) => {
    setUpdatingId(biz.id + field);

    const { error } = await supabase
      .from('businesses')
      .update({ [field]: value })
      .eq('id', biz.id);

    // When approving a shop, auto-approve all its pending products too
    if (!error && field === 'is_approved' && value === true) {
      await supabase
        .from('products')
        .update({ is_approved: true })
        .eq('business_id', biz.id)
        .eq('is_approved', false);

      // Reflect in local products list
      setProducts(prev =>
        prev.map(p => p.business_id === biz.id ? { ...p, is_approved: true } : p),
      );
    }

    setUpdatingId(null);
    if (!error) {
      setBusinesses(prev => prev.map(b => b.id === biz.id ? { ...b, [field]: value } : b));
    } else {
      Alert.alert('Error', 'Could not update business.');
    }
  };

  const handleProductUpdate = async (product: Product, is_approved: boolean) => {
    setUpdatingId(product.id + 'is_approved');
    const { error } = await supabase
      .from('products')
      .update({ is_approved })
      .eq('id', product.id);
    setUpdatingId(null);
    if (!error) {
      setProducts(prev => prev.map(p => p.id === product.id ? { ...p, is_approved } : p));
    } else {
      Alert.alert('Error', 'Could not update product.');
    }
  };

  const handleReportUpdate = async (report: ReportRow, status: 'reviewed' | 'dismissed') => {
    setUpdatingId(report.id);
    await adminUpdateReport(report.id, status);
    setUpdatingId(null);
    setReports(prev => prev.map(r => r.id === report.id ? { ...r, status } : r));
  };

  const pendingBusinesses = businesses.filter(b => !b.is_approved);
  const pendingProducts = products.filter(p => !p.is_approved);
  const pendingReports = reports.filter(r => r.status === 'pending');

  const statCards = stats
    ? [
        { icon: '🏪', value: stats.totalBusinesses.toString(), label: 'Total Shops', color: colors.primary },
        { icon: '✅', value: (stats.totalBusinesses - stats.pendingBusinesses).toString(), label: 'Approved', color: colors.success },
        { icon: '⏳', value: stats.pendingBusinesses.toString(), label: 'Pending', color: colors.warning },
        { icon: '📦', value: stats.pendingProducts.toString(), label: 'Pending Products', color: colors.info },
      ]
    : [];

  // While auth is resolving, or for any non-admin caller, render a blank
  // gate. The useEffect above will redirect; this just stops admin UI
  // from flashing if the redirect hasn't fired yet.
  if (isLoading || !isAdmin) {
    return (
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 }}>
          <Ionicons name="lock-closed-outline" size={56} color={colors.error} />
          <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>Access Denied</Text>
          <Text style={{ fontSize: 14, color: colors.textMuted, textAlign: 'center' }}>
            This page is restricted to administrators only.
          </Text>
          <TouchableOpacity
            style={{ marginTop: 8, paddingHorizontal: 24, paddingVertical: 10, backgroundColor: colors.primary, borderRadius: 20 }}
            onPress={() => router.replace('/(tabs)')}
          >
            <Text style={{ color: colors.white, fontWeight: '700' }}>Go Home</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['bottom']}>
      {/* Header */}
      <LinearGradient colors={[colors.primaryDark, colors.primary]} style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.white} />
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>Admin Dashboard</Text>
          <Text style={styles.headerSubtitle}>Welcome, {profile?.full_name}</Text>
        </View>
        <TouchableOpacity style={styles.refreshBtn} onPress={loadData}>
          <Ionicons name="refresh-outline" size={18} color={colors.white} />
        </TouchableOpacity>
      </LinearGradient>

      {/* Stats */}
      {loading ? (
        <View style={styles.loadingStats}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <View style={styles.statsGrid}>
          {statCards.map(stat => (
            <View key={stat.label} style={styles.statCard}>
              <Text style={styles.statEmoji}>{stat.icon}</Text>
              <Text style={[styles.statValue, { color: stat.color }]}>{stat.value}</Text>
              <Text style={styles.statLabel}>{stat.label}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Tabs */}
      <View style={styles.tabs}>
        {(['overview', 'businesses', 'products', 'reports'] as AdminTab[]).map(tab => (
          <TouchableOpacity
            key={tab}
            style={[styles.tab, activeTab === tab && styles.tabActive]}
            onPress={() => setActiveTab(tab)}
          >
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
              {tab === 'businesses' && pendingBusinesses.length > 0
                ? ` (${pendingBusinesses.length})`
                : tab === 'products' && pendingProducts.length > 0
                ? ` (${pendingProducts.length})`
                : tab === 'reports' && pendingReports.length > 0
                ? ` (${pendingReports.length})`
                : ''}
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
              {
                icon: 'checkmark-circle-outline',
                label: 'Approve Pending Businesses',
                count: pendingBusinesses.length,
                color: colors.warning,
                onPress: () => setActiveTab('businesses'),
              },
              {
                icon: 'cube-outline',
                label: 'Approve Pending Products',
                count: pendingProducts.length,
                color: colors.info,
                onPress: () => setActiveTab('products'),
              },
              {
                icon: 'flag-outline',
                label: 'Review Reports',
                count: pendingReports.length,
                color: colors.error,
                onPress: () => setActiveTab('reports'),
              },
              {
                icon: 'people-outline',
                label: 'Total Users',
                count: stats?.totalUsers ?? 0,
                color: colors.info,
                onPress: () => {},
              },
              {
                icon: 'star-outline',
                label: 'Featured Businesses',
                count: businesses.filter(b => b.is_featured).length,
                color: colors.accent,
                onPress: () => setActiveTab('businesses'),
              },
            ].map(action => (
              <TouchableOpacity key={action.label} style={styles.actionCard} onPress={action.onPress} activeOpacity={0.8}>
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
            <Text style={styles.sectionTitle}>All Businesses ({businesses.length})</Text>
            {businesses.map(biz => (
              <View key={biz.id} style={styles.bizCard}>
                <View style={styles.bizInfo}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Text style={styles.bizName} numberOfLines={1}>{biz.shop_name}</Text>
                    {biz.is_verified && (
                      <Ionicons name="checkmark-circle" size={13} color={colors.primary} />
                    )}
                  </View>
                  <Text style={styles.bizMeta}>{biz.city}, {biz.country}</Text>
                </View>

                {/* Action buttons */}
                <View style={styles.bizActions}>
                  {/* Approve toggle */}
                  <TouchableOpacity
                    style={[
                      styles.adminBtn,
                      { backgroundColor: biz.is_approved ? colors.successLight : colors.warningLight },
                    ]}
                    onPress={() => handleBizUpdate(biz, 'is_approved', !biz.is_approved)}
                    disabled={updatingId === biz.id + 'is_approved'}
                    activeOpacity={0.8}
                  >
                    {updatingId === biz.id + 'is_approved' ? (
                      <ActivityIndicator size={10} color={biz.is_approved ? colors.success : colors.warning} />
                    ) : (
                      <Text style={[styles.adminBtnText, { color: biz.is_approved ? colors.success : colors.warning }]}>
                        {biz.is_approved ? '✓ OK' : 'Approve'}
                      </Text>
                    )}
                  </TouchableOpacity>

                  {/* Verify toggle */}
                  <TouchableOpacity
                    style={[
                      styles.adminBtn,
                      { backgroundColor: biz.is_verified ? colors.primaryLight : colors.surface },
                    ]}
                    onPress={() => handleBizUpdate(biz, 'is_verified', !biz.is_verified)}
                    disabled={updatingId === biz.id + 'is_verified'}
                    activeOpacity={0.8}
                  >
                    {updatingId === biz.id + 'is_verified' ? (
                      <ActivityIndicator size={10} color={colors.primary} />
                    ) : (
                      <Ionicons
                        name={biz.is_verified ? 'checkmark-circle' : 'checkmark-circle-outline'}
                        size={14}
                        color={biz.is_verified ? colors.primary : colors.textMuted}
                      />
                    )}
                  </TouchableOpacity>

                  {/* Feature toggle */}
                  <TouchableOpacity
                    style={[
                      styles.adminBtn,
                      { backgroundColor: biz.is_featured ? colors.accentLight : colors.surface },
                    ]}
                    onPress={() => handleBizUpdate(biz, 'is_featured', !biz.is_featured)}
                    disabled={updatingId === biz.id + 'is_featured'}
                    activeOpacity={0.8}
                  >
                    {updatingId === biz.id + 'is_featured' ? (
                      <ActivityIndicator size={10} color={colors.accent} />
                    ) : (
                      <Ionicons
                        name={biz.is_featured ? 'star' : 'star-outline'}
                        size={14}
                        color={biz.is_featured ? colors.accent : colors.textMuted}
                      />
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            ))}

            {businesses.length === 0 && (
              <View style={styles.emptySection}>
                <Ionicons name="storefront-outline" size={40} color={colors.border} />
                <Text style={styles.emptyTitle}>No businesses yet</Text>
              </View>
            )}
          </View>
        )}

        {activeTab === 'products' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Products ({products.length})</Text>
            {products.length === 0 ? (
              <View style={styles.emptySection}>
                <Ionicons name="cube-outline" size={40} color={colors.border} />
                <Text style={styles.emptyTitle}>No products yet</Text>
              </View>
            ) : (
              products.map(product => (
                <View key={product.id} style={styles.bizCard}>
                  <View style={styles.bizInfo}>
                    <Text style={styles.bizName} numberOfLines={1}>{product.name}</Text>
                    <Text style={styles.bizMeta}>
                      {product.business?.shop_name ?? '—'} · {product.price} {product.currency ?? 'GBP'}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[
                      styles.adminBtn,
                      { backgroundColor: product.is_approved ? colors.successLight : colors.warningLight },
                    ]}
                    onPress={() => handleProductUpdate(product, !product.is_approved)}
                    disabled={updatingId === product.id + 'is_approved'}
                    activeOpacity={0.8}
                  >
                    {updatingId === product.id + 'is_approved' ? (
                      <ActivityIndicator size={10} color={product.is_approved ? colors.success : colors.warning} />
                    ) : (
                      <Text style={[styles.adminBtnText, { color: product.is_approved ? colors.success : colors.warning }]}>
                        {product.is_approved ? '✓ Live' : 'Approve'}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              ))
            )}
          </View>
        )}

        {activeTab === 'reports' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Reports ({reports.length})</Text>
            {reports.length === 0 ? (
              <View style={styles.emptySection}>
                <Ionicons name="flag-outline" size={48} color={colors.border} />
                <Text style={styles.emptyTitle}>No Reports</Text>
                <Text style={styles.emptySubtitle}>Reports submitted by users will appear here.</Text>
              </View>
            ) : (
              reports.map(report => (
                <View key={report.id} style={styles.reportCard}>
                  <View style={styles.reportInfo}>
                    <Text style={styles.reportReason}>{report.reason}</Text>
                    <Text style={styles.reportMeta}>
                      {report.businesses?.shop_name
                        ? `Shop: ${report.businesses.shop_name}`
                        : 'Product report'}{' '}
                      · {report.profiles?.full_name ?? 'Anonymous'}
                    </Text>
                    <Text style={styles.reportDate}>
                      {new Date(report.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </Text>
                  </View>
                  <View style={styles.reportActions}>
                    {report.status === 'pending' ? (
                      <>
                        <TouchableOpacity
                          style={[styles.reportBtn, { backgroundColor: colors.successLight }]}
                          onPress={() => handleReportUpdate(report, 'reviewed')}
                          disabled={updatingId === report.id}
                        >
                          {updatingId === report.id
                            ? <ActivityIndicator size={10} color={colors.success} />
                            : <Text style={[styles.reportBtnText, { color: colors.success }]}>Done</Text>
                          }
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.reportBtn, { backgroundColor: colors.surface }]}
                          onPress={() => handleReportUpdate(report, 'dismissed')}
                          disabled={updatingId === report.id}
                        >
                          <Text style={[styles.reportBtnText, { color: colors.textMuted }]}>Dismiss</Text>
                        </TouchableOpacity>
                      </>
                    ) : (
                      <View style={[
                        styles.reportStatusBadge,
                        { backgroundColor: report.status === 'reviewed' ? colors.successLight : colors.surface },
                      ]}>
                        <Text style={[
                          styles.reportBtnText,
                          { color: report.status === 'reviewed' ? colors.success : colors.textMuted },
                        ]}>
                          {report.status}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
              ))
            )}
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
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingHorizontal: spacing.xl, paddingVertical: spacing.xl,
  },
  backBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center',
  },
  refreshBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center',
  },
  headerText: { flex: 1 },
  headerTitle: { fontSize: 18, fontWeight: '800', color: colors.white },
  headerSubtitle: { fontSize: 12, color: 'rgba(255,255,255,0.75)' },
  loadingStats: { height: 80, alignItems: 'center', justifyContent: 'center' },
  statsGrid: {
    flexDirection: 'row', paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg, gap: spacing.sm,
  },
  statCard: {
    flex: 1, backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.lg,
    padding: spacing.md, alignItems: 'center', gap: 3, ...shadows.sm,
  },
  statEmoji: { fontSize: 20 },
  statValue: { fontSize: 18, fontWeight: '800' },
  statLabel: { fontSize: 10, color: colors.textMuted, textAlign: 'center', fontWeight: '600' },
  tabs: {
    flexDirection: 'row', marginHorizontal: spacing.xl,
    backgroundColor: colors.surface, borderRadius: borderRadius.lg,
    padding: 4, marginBottom: spacing.lg,
  },
  tab: { flex: 1, paddingVertical: 8, borderRadius: borderRadius.md, alignItems: 'center' },
  tabActive: { backgroundColor: colors.surfaceElevated, ...shadows.sm },
  tabText: { fontSize: 10, fontWeight: '600', color: colors.textMuted },
  tabTextActive: { color: colors.primary },
  scroll: { flex: 1 },
  section: { paddingHorizontal: spacing.xl, gap: spacing.md },
  sectionTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.sm },
  actionCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.lg,
    padding: spacing.lg, ...shadows.sm,
  },
  actionIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.text },
  actionBadge: {
    paddingHorizontal: spacing.sm, paddingVertical: 2,
    borderRadius: borderRadius.full, minWidth: 24, alignItems: 'center',
  },
  actionBadgeText: { fontSize: 11, fontWeight: '800', color: colors.white },

  // Business card
  bizCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.lg,
    padding: spacing.md, gap: spacing.sm, ...shadows.sm,
  },
  bizInfo: { flex: 1, gap: 3 },
  bizName: { fontSize: 13, fontWeight: '600', color: colors.text },
  bizMeta: { fontSize: 11, color: colors.textMuted },
  bizActions: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center' },
  adminBtn: {
    paddingHorizontal: 8, paddingVertical: 4,
    borderRadius: borderRadius.sm, minWidth: 28, alignItems: 'center', justifyContent: 'center',
  },
  adminBtnText: { fontSize: 10, fontWeight: '700' },

  // Reports
  reportCard: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md,
    backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.lg,
    padding: spacing.md, ...shadows.sm,
  },
  reportInfo: { flex: 1, gap: 3 },
  reportReason: { fontSize: 13, fontWeight: '600', color: colors.text },
  reportMeta: { fontSize: 11, color: colors.textSecondary },
  reportDate: { fontSize: 10, color: colors.textMuted },
  reportActions: { flexDirection: 'row', gap: spacing.xs },
  reportBtn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: borderRadius.sm },
  reportBtnText: { fontSize: 10, fontWeight: '700' },
  reportStatusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: borderRadius.sm },

  emptySection: {
    alignItems: 'center', justifyContent: 'center',
    padding: spacing.xxxl, gap: spacing.lg, marginTop: spacing.xxxl,
  },
  emptyTitle: { ...typography.h3, color: colors.text },
  emptySubtitle: { ...typography.body, color: colors.textMuted, textAlign: 'center', lineHeight: 22 },
});
