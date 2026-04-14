import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { getMyBusiness, getMyProducts, getProductCount } from '../../src/services/api';
import { supabase, isSupabaseConfigured } from '../../src/lib/supabase';
import { useAuth } from '../../src/contexts/AuthContext';
import type { Business, Product } from '../../src/types';

const CURRENCIES_MAP: Record<string, string> = { EUR: '€', GBP: '£', USD: '$', CAD: 'CA$' };

export default function BusinessDashboard() {
  const { user } = useAuth();
  const [myBusiness, setMyBusiness] = useState<Business | null>(null);
  const [myProducts, setMyProducts] = useState<Product[]>([]);
  const [productCount, setProductCount] = useState(0);
  const [productLimit, setProductLimit] = useState(200);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    if (!user) return;
    const { data: biz } = await getMyBusiness(user.id);
    setMyBusiness(biz);
    if (biz) {
      const [{ data: prods }, countRes] = await Promise.all([
        getMyProducts(biz.id),
        getProductCount(biz.id),
      ]);
      setMyProducts(prods);
      setProductCount(countRes.count);
      setProductLimit(countRes.limit);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();

    // Real-time subscription — update stats when business row changes
    if (!isSupabaseConfigured || !user) return;
    const channel = supabase
      .channel('dashboard-business')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'businesses',
          filter: `owner_id=eq.${user.id}`,
        },
        payload => {
          if (payload.new) {
            setMyBusiness(prev =>
              prev ? { ...prev, ...(payload.new as Partial<Business>) } : prev,
            );
          }
        },
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user]);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!myBusiness) {
    return (
      <View style={styles.centered}>
        <Text style={styles.noBusinessEmoji}>🏪</Text>
        <Text style={styles.noBusinessTitle}>No Business Yet</Text>
        <Text style={styles.noBusinessSub}>Create your shop to start reaching customers.</Text>
        <TouchableOpacity
          style={styles.createBtn}
          onPress={() => router.push('/business/create')}
        >
          <Text style={styles.createBtnText}>Create Shop</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const stats = [
    { icon: '👁️', value: (myBusiness as any).view_count?.toString() ?? '0', label: 'Profile Views', change: 'Total' },
    { icon: '💬', value: (myBusiness as any).whatsapp_click_count?.toString() ?? '0', label: 'WhatsApp Clicks', change: 'Total' },
    { icon: '❤️', value: '—', label: 'Favorites', change: 'Coming soon' },
    { icon: '⭐', value: myBusiness.rating.toFixed(1), label: 'Rating', change: `${myBusiness.review_count} reviews` },
  ];

  return (
    <SafeAreaView style={styles.root} edges={['bottom']}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Business header */}
        <LinearGradient
          colors={[colors.primaryDark, colors.primary]}
          style={styles.header}
        >
          <View style={styles.businessInfo}>
            {myBusiness.logo_url ? (
              <Image source={{ uri: myBusiness.logo_url }} style={styles.logo} />
            ) : (
              <View style={[styles.logo, styles.logoPlaceholder]}>
                <Text style={{ fontSize: 28 }}>🏪</Text>
              </View>
            )}
            <View style={styles.businessText}>
              <Text style={styles.businessName}>{myBusiness.shop_name}</Text>
              <Text style={styles.businessLocation}>
                📍 {myBusiness.city}, {myBusiness.country}
              </Text>
              <View style={styles.statusRow}>
                {myBusiness.is_approved ? (
                  <View style={styles.approvedBadge}>
                    <Ionicons name="checkmark-circle" size={12} color={colors.success} />
                    <Text style={styles.approvedText}>Approved</Text>
                  </View>
                ) : (
                  <View style={styles.pendingBadge}>
                    <Ionicons name="time-outline" size={12} color={colors.warning} />
                    <Text style={styles.pendingText}>Pending Approval</Text>
                  </View>
                )}
              </View>
            </View>
          </View>
          <TouchableOpacity style={styles.editBtn} onPress={() => {}}>
            <Ionicons name="pencil" size={16} color={colors.primary} />
            <Text style={styles.editBtnText}>Edit Profile</Text>
          </TouchableOpacity>
        </LinearGradient>

        {/* Stats grid */}
        <View style={styles.statsGrid}>
          {stats.map(stat => (
            <View key={stat.label} style={styles.statCard}>
              <Text style={styles.statEmoji}>{stat.icon}</Text>
              <Text style={styles.statValue}>{stat.value}</Text>
              <Text style={styles.statLabel}>{stat.label}</Text>
              <Text style={styles.statChange}>{stat.change}</Text>
            </View>
          ))}
        </View>

        {/* Quick actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.actionsGrid}>
            {[
              {
                icon: 'add-circle-outline',
                label: productCount >= productLimit ? 'Limit Reached' : 'Add Product',
                color: productCount >= productLimit ? colors.textMuted : colors.primary,
                onPress: () => productCount < productLimit ? router.push('/business/add-product') : undefined,
              },
              { icon: 'images-outline', label: 'Update Photos', color: colors.info, onPress: () => {} },
              { icon: 'location-outline', label: 'Update Location', color: colors.success, onPress: () => {} },
              { icon: 'share-outline', label: 'Share Profile', color: colors.secondary, onPress: () => {} },
            ].map(action => (
              <TouchableOpacity key={action.label} style={styles.actionCard} onPress={action.onPress} activeOpacity={0.8}>
                <View style={[styles.actionIcon, { backgroundColor: `${action.color}15` }]}>
                  <Ionicons name={action.icon as any} size={22} color={action.color} />
                </View>
                <Text style={styles.actionLabel}>{action.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* My products */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>My Products</Text>
            {productCount < productLimit && (
              <TouchableOpacity onPress={() => router.push('/business/add-product')}>
                <Text style={styles.addBtn}>+ Add New</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Product limit meter */}
          <View style={styles.limitMeter}>
            <View style={styles.limitMeterHeader}>
              <Text style={styles.limitMeterLabel}>
                {productCount} / {productLimit} products
              </Text>
              {productCount >= productLimit && (
                <Text style={styles.limitReachedTag}>Limit reached</Text>
              )}
            </View>
            <View style={styles.limitBarBg}>
              <View
                style={[
                  styles.limitBarFill,
                  {
                    width: `${Math.min((productCount / productLimit) * 100, 100)}%` as `${number}%`,
                    backgroundColor: productCount >= productLimit ? colors.error : colors.primary,
                  },
                ]}
              />
            </View>
          </View>
          {myProducts.length === 0 ? (
            <View style={styles.emptyProducts}>
              <Text style={styles.emptyEmoji}>📦</Text>
              <Text style={styles.emptyText}>No products yet</Text>
              <TouchableOpacity
                style={styles.addProductCta}
                onPress={() => router.push('/business/add-product')}
              >
                <Text style={styles.addProductCtaText}>Add your first product</Text>
              </TouchableOpacity>
            </View>
          ) : productCount >= productLimit ? (
            <View style={styles.limitReachedBanner}>
              <Ionicons name="lock-closed-outline" size={20} color={colors.error} />
              <Text style={styles.limitReachedText}>
                You've reached the 200-product limit. Remove a product to add new ones.
              </Text>
            </View>
          ) : (
            myProducts.map(product => (
              <View key={product.id} style={styles.productRow}>
                {product.images[0] ? (
                  <Image source={{ uri: product.images[0] }} style={styles.productThumb} />
                ) : (
                  <View style={[styles.productThumb, styles.productThumbPlaceholder]}>
                    <Text style={{ fontSize: 20 }}>📦</Text>
                  </View>
                )}
                <View style={styles.productInfo}>
                  <Text style={styles.productName} numberOfLines={1}>{product.name}</Text>
                  <Text style={styles.productPrice}>
                    {CURRENCIES_MAP[product.currency] ?? product.currency}{product.price.toFixed(0)}
                  </Text>
                  <View style={[
                    styles.stockBadge,
                    { backgroundColor: product.stock_status === 'in_stock' ? colors.successLight : colors.warningLight }
                  ]}>
                    <Text style={[
                      styles.stockText,
                      { color: product.stock_status === 'in_stock' ? colors.success : colors.warning }
                    ]}>
                      {product.stock_status === 'in_stock' ? 'In Stock' : 'Limited'}
                    </Text>
                  </View>
                </View>
                <View style={styles.productActions}>
                  <TouchableOpacity style={styles.productActionBtn}>
                    <Ionicons name="pencil-outline" size={16} color={colors.primary} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.productActionBtn}>
                    <Ionicons name="trash-outline" size={16} color={colors.error} />
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </View>

        {/* Subscription */}
        <TouchableOpacity style={styles.subscriptionCard} activeOpacity={0.9}>
          <LinearGradient
            colors={['#92400E', '#B45309']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.subscriptionGradient}
          >
            <View style={styles.subscriptionContent}>
              <Text style={styles.subscriptionEmoji}>⭐</Text>
              <View style={styles.subscriptionText}>
                <Text style={styles.subscriptionTitle}>Upgrade to Featured</Text>
                <Text style={styles.subscriptionSub}>Get 5x more visibility & priority listing</Text>
              </View>
            </View>
            <Ionicons name="arrow-forward" size={20} color={colors.white} />
          </LinearGradient>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl },
  noBusinessEmoji: { fontSize: 52 },
  noBusinessTitle: { ...typography.h2, color: colors.text },
  noBusinessSub: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  createBtn: {
    backgroundColor: colors.primary, paddingHorizontal: spacing.xxl, paddingVertical: 14,
    borderRadius: borderRadius.full,
  },
  createBtnText: { fontSize: 15, fontWeight: '700', color: colors.white },
  header: { padding: spacing.xl, gap: spacing.lg },
  businessInfo: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  logo: { width: 72, height: 72, borderRadius: borderRadius.lg, backgroundColor: 'rgba(255,255,255,0.2)' },
  logoPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  businessText: { flex: 1, gap: 6 },
  businessName: { fontSize: 20, fontWeight: '800', color: colors.white },
  businessLocation: { fontSize: 13, color: 'rgba(255,255,255,0.8)' },
  statusRow: { flexDirection: 'row' },
  approvedBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.successLight, paddingHorizontal: 8, paddingVertical: 3, borderRadius: borderRadius.full,
  },
  approvedText: { fontSize: 11, fontWeight: '600', color: colors.success },
  pendingBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.warningLight, paddingHorizontal: 8, paddingVertical: 3, borderRadius: borderRadius.full,
  },
  pendingText: { fontSize: 11, fontWeight: '600', color: colors.warning },
  editBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.white, paddingHorizontal: spacing.lg, paddingVertical: 10,
    borderRadius: borderRadius.full, alignSelf: 'flex-start',
  },
  editBtnText: { fontSize: 13, fontWeight: '700', color: colors.primary },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', padding: spacing.xl, gap: spacing.md },
  statCard: {
    flex: 1, minWidth: '45%',
    backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.xl,
    padding: spacing.lg, gap: 4, alignItems: 'center', ...shadows.sm,
  },
  statEmoji: { fontSize: 24 },
  statValue: { fontSize: 22, fontWeight: '800', color: colors.text },
  statLabel: { fontSize: 12, color: colors.textMuted, textAlign: 'center' },
  statChange: { fontSize: 11, fontWeight: '600', color: colors.success },
  section: { paddingHorizontal: spacing.xl, marginBottom: spacing.xl, gap: spacing.md },
  sectionTitle: { ...typography.h3, color: colors.text },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addBtn: { fontSize: 14, fontWeight: '700', color: colors.primary },

  // Product limit meter
  limitMeter: { gap: 6 },
  limitMeterHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  limitMeterLabel: { fontSize: 12, color: colors.textMuted },
  limitReachedTag: {
    fontSize: 11, fontWeight: '700', color: colors.error,
    backgroundColor: colors.errorLight, paddingHorizontal: 7, paddingVertical: 2, borderRadius: borderRadius.full,
  },
  limitBarBg: { height: 6, backgroundColor: colors.border, borderRadius: 3, overflow: 'hidden' },
  limitBarFill: { height: '100%', borderRadius: 3 },

  // Limit reached banner
  limitReachedBanner: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm,
    backgroundColor: colors.errorLight, borderRadius: borderRadius.lg,
    padding: spacing.lg, borderWidth: 1, borderColor: colors.error + '30',
  },
  limitReachedText: { flex: 1, fontSize: 13, color: colors.error, lineHeight: 20 },
  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  actionCard: {
    flex: 1, minWidth: '45%',
    backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.xl,
    padding: spacing.lg, alignItems: 'center', gap: spacing.sm, ...shadows.sm,
  },
  actionIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { fontSize: 13, fontWeight: '600', color: colors.text, textAlign: 'center' },
  emptyProducts: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl },
  emptyEmoji: { fontSize: 40 },
  emptyText: { fontSize: 15, color: colors.textMuted },
  addProductCta: {
    backgroundColor: colors.primaryLight, paddingHorizontal: spacing.xl, paddingVertical: 10,
    borderRadius: borderRadius.full, borderWidth: 1, borderColor: colors.primary,
  },
  addProductCtaText: { fontSize: 14, fontWeight: '600', color: colors.primary },
  productRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.lg,
    padding: spacing.md, ...shadows.sm,
  },
  productThumb: { width: 56, height: 56, borderRadius: borderRadius.md, backgroundColor: colors.surface },
  productThumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  productInfo: { flex: 1, gap: 4 },
  productName: { fontSize: 14, fontWeight: '600', color: colors.text },
  productPrice: { fontSize: 15, fontWeight: '700', color: colors.primary },
  stockBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: borderRadius.full, alignSelf: 'flex-start' },
  stockText: { fontSize: 11, fontWeight: '600' },
  productActions: { flexDirection: 'row', gap: spacing.sm },
  productActionBtn: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
  },
  subscriptionCard: { marginHorizontal: spacing.xl, borderRadius: borderRadius.xl, overflow: 'hidden', ...shadows.md },
  subscriptionGradient: {},
  subscriptionContent: { flex: 1, flexDirection: 'row', alignItems: 'center', padding: spacing.xl, gap: spacing.lg },
  subscriptionEmoji: { fontSize: 32 },
  subscriptionText: { flex: 1, gap: 4 },
  subscriptionTitle: { fontSize: 16, fontWeight: '800', color: colors.white },
  subscriptionSub: { fontSize: 12, color: 'rgba(255,255,255,0.8)' },
});
