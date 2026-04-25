import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Modal,
  TextInput,
  Alert,
  Share,
  RefreshControl,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import {
  getMyBusiness,
  getMyProducts,
  getProductCount,
  updateProductStock,
  updatePromotion,
  deleteProduct,
  getReviews,
} from '../../src/services/api';
import { supabase, isSupabaseConfigured } from '../../src/lib/supabase';
import { useAuth } from '../../src/contexts/AuthContext';
import type { Business, Product, Review } from '../../src/types';

const CURRENCIES_MAP: Record<string, string> = { EUR: '€', GBP: '£', USD: '$', CAD: 'CA$' };
const STOCK_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  in_stock:     { label: 'In Stock', color: colors.success,  bg: colors.successLight },
  limited:      { label: 'Limited',  color: colors.warning,  bg: colors.warningLight },
  out_of_stock: { label: 'Sold Out', color: colors.error,    bg: colors.errorLight   },
};
const STOCK_CYCLE: Array<'in_stock' | 'limited' | 'out_of_stock'> = ['in_stock', 'limited', 'out_of_stock'];

export default function BusinessDashboard() {
  const { user } = useAuth();
  const { width } = useWindowDimensions();

  const [myBusiness,  setMyBusiness]  = useState<Business | null>(null);
  const [myProducts,  setMyProducts]  = useState<Product[]>([]);
  const [productCount, setProductCount] = useState(0);
  const [productLimit, setProductLimit] = useState(200);
  const [loading,     setLoading]     = useState(true);
  const [refreshing,  setRefreshing]  = useState(false);
  const [reviews,     setReviews]     = useState<Review[]>([]);
  const [favCount,    setFavCount]    = useState<number | null>(null);

  // Promotion modal
  const [showPromoModal, setShowPromoModal] = useState(false);
  const [promoText,  setPromoText]  = useState('');
  const [savingPromo, setSavingPromo] = useState(false);

  // Responsive helpers
  const isWide     = width >= 600;
  const colCount   = isWide ? 4 : 2;
  const cardWidth  = (width - spacing.xl * 2 - spacing.md * (colCount - 1)) / colCount;

  // Product grid uses its own column count so 4-up doesn't cram the
  // image+name+price+actions card on tablet. 2 on mobile, 3 on tablet.
  const productCols      = isWide ? 3 : 2;
  const productCardWidth = (width - spacing.xl * 2 - spacing.md * (productCols - 1)) / productCols;

  const loadData = useCallback(async () => {
    if (!user) return;
    const { data: biz } = await getMyBusiness(user.id);
    setMyBusiness(biz);

    if (biz) {
      const [{ data: prods }, countRes, { data: revData }] = await Promise.all([
        getMyProducts(biz.id),
        getProductCount(biz.id),
        getReviews(biz.id),
      ]);
      setMyProducts(prods ?? []);
      setProductCount(countRes.count);
      setProductLimit(countRes.limit);
      setReviews(revData ?? []);

      if (isSupabaseConfigured) {
        const { count } = await supabase
          .from('favorites')
          .select('*', { count: 'exact', head: true })
          .eq('business_id', biz.id);
        setFavCount(count ?? 0);
      }
    }
  }, [user]);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    await loadData();
    setLoading(false);
  }, [loadData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  useEffect(() => {
    bootstrap();

    if (!isSupabaseConfigured || !user) return;
    const channel = supabase
      .channel('dashboard-biz')
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'businesses', filter: `owner_id=eq.${user.id}` },
        payload => {
          if (payload.new) {
            setMyBusiness(prev => ({ ...(prev ?? {}), ...(payload.new as Business) }));
          }
        })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user]);

  // Refetch when the dashboard re-enters focus (e.g. user returns from
  // edit screen). Realtime postgres_changes only fires when the table is
  // in supabase_realtime publication; this guarantees the UI refreshes
  // either way.
  const didMount = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (didMount.current) {
        loadData();
      } else {
        didMount.current = true;
      }
    }, [loadData]),
  );

  // Realtime: when a customer leaves a new review for this owner's shop,
  // refetch so the dashboard's review list and rating stats stay live.
  // Latest-callback ref pattern keeps the effect's only dep on myBusiness.id.
  const loadDataRef = useRef(loadData);
  useEffect(() => { loadDataRef.current = loadData; }, [loadData]);
  useEffect(() => {
    if (!isSupabaseConfigured || !myBusiness?.id) return;
    const channelName = `dashboard-reviews-${myBusiness.id}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'reviews',
          filter: `business_id=eq.${myBusiness.id}`,
        },
        () => { loadDataRef.current(); },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [myBusiness?.id]);

  // ── Actions ──────────────────────────────────────────────────────────────────

  const cycleStock = async (product: Product) => {
    const idx  = STOCK_CYCLE.indexOf(product.stock_status as typeof STOCK_CYCLE[number]);
    const next = STOCK_CYCLE[(idx + 1) % STOCK_CYCLE.length];
    setMyProducts(prev => prev.map(p => p.id === product.id ? { ...p, stock_status: next } : p));
    const { error } = await updateProductStock(product.id, next);
    if (error) {
      setMyProducts(prev => prev.map(p => p.id === product.id ? { ...p, stock_status: product.stock_status } : p));
      Alert.alert('Error', 'Could not update stock status.');
    }
  };

  const handleDeleteProduct = (product: Product) => {
    Alert.alert(
      'Delete Product',
      `Delete "${product.name}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: async () => {
            setMyProducts(prev => prev.filter(p => p.id !== product.id));
            setProductCount(prev => Math.max(0, prev - 1));
            const { error } = await deleteProduct(product.id);
            if (error) {
              setMyProducts(prev => [product, ...prev]);
              setProductCount(prev => prev + 1);
              Alert.alert('Error', 'Could not delete product. Please try again.');
            }
          },
        },
      ],
    );
  };

  const openPromoModal = () => {
    setPromoText(myBusiness?.promotion_text ?? '');
    setShowPromoModal(true);
  };

  const savePromo = async () => {
    if (!myBusiness) return;
    setSavingPromo(true);
    const { data, error } = await updatePromotion(myBusiness.id, promoText);
    setSavingPromo(false);
    if (error) { Alert.alert('Error', 'Could not save promotion.'); return; }
    if (data) setMyBusiness(data);
    setShowPromoModal(false);
  };

  const shareProfile = () => {
    if (!myBusiness) return;
    Share.share({
      title: `${myBusiness.shop_name} on Dakakeen`,
      message: `Check out ${myBusiness.shop_name} on Dakakeen!\ndakakeen.app/shop/${myBusiness.id}`,
    });
  };

  const inviteBusiness = () => {
    Share.share({
      title: 'Join Dakakeen',
      message: `I'm on Dakakeen — the app for Sudanese businesses! Join at dakakeen.app/join`,
    });
  };

  // ── Loading / Empty ──────────────────────────────────────────────────────────

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading your store…</Text>
      </View>
    );
  }

  if (!myBusiness) {
    return (
      <View style={styles.centered}>
        <View style={styles.emptyIconWrap}>
          <Text style={{ fontSize: 52 }}>🏪</Text>
        </View>
        <Text style={styles.emptyTitle}>No Store Yet</Text>
        <Text style={styles.emptySub}>Create your shop and start reaching thousands of Sudanese diaspora customers.</Text>
        <TouchableOpacity style={styles.createBtn} onPress={() => router.push('/business/create')}>
          <Ionicons name="add-circle-outline" size={20} color={colors.white} />
          <Text style={styles.createBtnText}>Create My Store</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const hasPromo = !!(myBusiness.promotion_text &&
    (!myBusiness.promotion_expires_at || new Date(myBusiness.promotion_expires_at) > new Date()));

  const pct = Math.min((productCount / productLimit) * 100, 100);
  const barColor = pct >= 100 ? colors.error : pct >= 80 ? colors.warning : colors.primary;

  const stats = [
    { icon: '👁️', value: (myBusiness as any).view_count ?? 0,         label: 'Views'      },
    { icon: '💬', value: (myBusiness as any).whatsapp_click_count ?? 0, label: 'WhatsApp'   },
    { icon: '❤️', value: favCount ?? '…',                               label: 'Favorites'  },
    { icon: '⭐', value: myBusiness.rating.toFixed(1),                  label: `${myBusiness.review_count} reviews` },
  ];

  const quickActions = [
    {
      icon: 'add-circle-outline' as const,
      label: productCount >= productLimit ? 'Limit Reached' : 'Add Product',
      color: productCount >= productLimit ? colors.textMuted : colors.primary,
      onPress: () => productCount < productLimit ? router.push('/business/add-product') : undefined,
    },
    {
      icon: 'pricetag-outline' as const,
      label: hasPromo ? 'Edit Offer' : 'Add Offer',
      color: colors.warning,
      onPress: openPromoModal,
    },
    {
      icon: 'share-outline' as const,
      label: 'Share Shop',
      color: colors.secondary,
      onPress: shareProfile,
    },
    {
      icon: 'people-outline' as const,
      label: 'Invite Business',
      color: colors.success,
      onPress: inviteBusiness,
    },
  ];

  return (
    <SafeAreaView style={styles.root} edges={['bottom']}>

      {/* ── Promotion Modal ────────────────────────────────────────────────── */}
      <Modal visible={showPromoModal} transparent animationType="slide" onRequestClose={() => setShowPromoModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Active Offer</Text>
            <Text style={styles.modalSub}>A short deal shown on your shop page and the home feed.</Text>
            <TextInput
              style={styles.promoInput}
              placeholder='"20% off all items this weekend!"'
              placeholderTextColor={colors.textMuted}
              multiline
              numberOfLines={3}
              value={promoText}
              onChangeText={setPromoText}
              maxLength={120}
            />
            <Text style={styles.promoCharCount}>{promoText.length}/120</Text>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowPromoModal(false)}>
                <Text style={styles.modalCancelTxt}>Cancel</Text>
              </TouchableOpacity>
              {promoText.trim() && (
                <TouchableOpacity style={styles.modalClearBtn} onPress={() => setPromoText('')}>
                  <Text style={styles.modalClearTxt}>Clear</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.modalSaveBtn, savingPromo && { opacity: 0.6 }]}
                onPress={savePromo} disabled={savingPromo}
              >
                {savingPromo
                  ? <ActivityIndicator size="small" color={colors.white} />
                  : <Text style={styles.modalSaveTxt}>Save Offer</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        {/* ── Hero Header ─────────────────────────────────────────────────── */}
        <View style={styles.heroWrapper}>
          {/* Cover photo */}
          {myBusiness.cover_url ? (
            <Image source={{ uri: myBusiness.cover_url }} style={styles.coverPhoto} />
          ) : (
            <LinearGradient colors={[colors.primaryDark, colors.primary]} style={styles.coverPhoto} />
          )}
          {/* Dark overlay for readability */}
          <View style={styles.coverOverlay} />

          {/* Content over cover */}
          <View style={styles.heroContent}>
            <View style={styles.heroTop}>
              <View style={styles.logoWrap}>
                {myBusiness.logo_url ? (
                  <Image source={{ uri: myBusiness.logo_url }} style={styles.logoImg} />
                ) : (
                  <View style={styles.logoPlaceholder}><Text style={{ fontSize: 30 }}>🏪</Text></View>
                )}
              </View>
              <View style={styles.heroMeta}>
                <View style={styles.heroNameRow}>
                  <Text style={styles.heroName} numberOfLines={1}>{myBusiness.shop_name}</Text>
                  {myBusiness.is_verified && (
                    <Ionicons name="checkmark-circle" size={18} color="rgba(255,255,255,0.9)" />
                  )}
                </View>
                <Text style={styles.heroCity}>📍 {myBusiness.city}, {myBusiness.country}</Text>
                <View style={myBusiness.is_approved ? styles.approvedBadge : styles.pendingBadge}>
                  <Ionicons
                    name={myBusiness.is_approved ? 'checkmark-circle' : 'time-outline'}
                    size={11}
                    color={myBusiness.is_approved ? colors.success : colors.warning}
                  />
                  <Text style={myBusiness.is_approved ? styles.approvedText : styles.pendingText}>
                    {myBusiness.is_approved ? 'Approved & Live' : 'Pending Approval'}
                  </Text>
                </View>
              </View>
            </View>

            <TouchableOpacity
              style={styles.editProfileBtn}
              onPress={() => router.push({ pathname: '/business/edit', params: { business: JSON.stringify(myBusiness) } })}
            >
              <Ionicons name="pencil-outline" size={15} color={colors.primary} />
              <Text style={styles.editProfileTxt}>Edit Profile</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Active Promo Banner ──────────────────────────────────────────── */}
        {hasPromo && (
          <TouchableOpacity style={styles.promoBanner} onPress={openPromoModal} activeOpacity={0.88}>
            <Ionicons name="pricetag" size={14} color={colors.white} />
            <Text style={styles.promoText} numberOfLines={1}>{myBusiness.promotion_text}</Text>
            <Text style={styles.promoEdit}>Edit →</Text>
          </TouchableOpacity>
        )}

        {/* ── Stats ───────────────────────────────────────────────────────── */}
        <View style={styles.statsRow}>
          {stats.map(s => (
            <View key={s.label} style={[styles.statCard, { width: cardWidth }]}>
              <Text style={styles.statEmoji}>{s.icon}</Text>
              <Text style={styles.statValue}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>

        {/* ── Quick Actions ────────────────────────────────────────────────── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={[styles.actionsGrid, isWide && styles.actionsGridWide]}>
            {quickActions.map(action => (
              <TouchableOpacity
                key={action.label}
                style={[styles.actionCard, { width: cardWidth }]}
                onPress={action.onPress}
                activeOpacity={0.8}
              >
                <View style={[styles.actionIconWrap, { backgroundColor: `${action.color}18` }]}>
                  <Ionicons name={action.icon} size={24} color={action.color} />
                </View>
                <Text style={styles.actionLabel} numberOfLines={1}>{action.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* ── Products ─────────────────────────────────────────────────────── */}
        <View style={styles.section}>
          {/* Header */}
          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>My Products</Text>
            {productCount < productLimit && (
              <TouchableOpacity
                style={styles.addProductPill}
                onPress={() => router.push('/business/add-product')}
              >
                <Ionicons name="add" size={14} color={colors.white} />
                <Text style={styles.addProductPillTxt}>Add New</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Usage bar */}
          <View style={styles.usageBar}>
            <View style={styles.usageBarMeta}>
              <Text style={styles.usageLabel}>{productCount} / {productLimit} products</Text>
              {pct >= 100 && <Text style={styles.limitTag}>Limit reached</Text>}
              {pct >= 80 && pct < 100 && <Text style={styles.warnTag}>{(productLimit - productCount)} slots left</Text>}
            </View>
            <View style={styles.usageTrack}>
              <View style={[styles.usageFill, { width: `${pct}%` as `${number}%`, backgroundColor: barColor }]} />
            </View>
          </View>

          {/* List */}
          {myProducts.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={{ fontSize: 36 }}>📦</Text>
              <Text style={styles.emptyBoxTitle}>No products yet</Text>
              <TouchableOpacity
                style={styles.addProductCta}
                onPress={() => router.push('/business/add-product')}
              >
                <Text style={styles.addProductCtaTxt}>Add your first product</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.productList}>
              {/* Vertical 2-col (mobile) / 3-col (tablet) grid. The outer
                  ScrollView already handles vertical scrolling — this
                  flex-wrap row just lays cards out in rows. */}
              <View style={styles.productGrid}>
                {myProducts.map(product => {
                  const stock = STOCK_LABELS[product.stock_status] ?? STOCK_LABELS.in_stock;
                  return (
                    <View
                      key={product.id}
                      style={[styles.productCardGrid, { width: productCardWidth }]}
                    >
                      {/* Thumb */}
                      <View style={styles.productThumbWrap}>
                        {product.images[0] ? (
                          <Image
                            source={{ uri: product.images[0] }}
                            style={styles.productThumbImg}
                          />
                        ) : (
                          <View style={[styles.productThumbImg, styles.productThumbEmpty]}>
                            <Text style={{ fontSize: 28 }}>📦</Text>
                          </View>
                        )}
                        {!product.is_approved && (
                          <View style={styles.pendingBadgeOverlay}>
                            <Text style={styles.pendingBadgeOverlayTxt}>Pending</Text>
                          </View>
                        )}
                      </View>

                      {/* Info */}
                      <View style={styles.productInfoGrid}>
                        <Text style={styles.productNameGrid} numberOfLines={1}>
                          {product.name}
                        </Text>
                        <Text style={styles.productPriceGrid}>
                          {CURRENCIES_MAP[product.currency] ?? product.currency}
                          {product.price.toFixed(0)}
                        </Text>
                        <TouchableOpacity
                          style={[styles.stockPillGrid, { backgroundColor: stock.bg }]}
                          onPress={() => cycleStock(product)}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                          <Text style={[styles.stockTxt, { color: stock.color }]}>
                            {stock.label} ↻
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {/* Actions */}
                      <View style={styles.productActionsGrid}>
                        <TouchableOpacity
                          style={styles.productBtnGrid}
                          onPress={() => router.push({
                            pathname: '/business/edit-product',
                            params: { product: JSON.stringify(product) },
                          })}
                          activeOpacity={0.8}
                        >
                          <Ionicons name="pencil-outline" size={13} color={colors.primary} />
                          <Text style={styles.productBtnGridTxt}>Edit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.productBtnGrid, styles.productBtnGridDanger]}
                          onPress={() => handleDeleteProduct(product)}
                          activeOpacity={0.8}
                        >
                          <Ionicons name="trash-outline" size={13} color={colors.error} />
                          <Text style={[styles.productBtnGridTxt, { color: colors.error }]}>
                            Delete
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}
              </View>

              {/* Manage all link */}
              <TouchableOpacity
                style={styles.manageAllBtn}
                onPress={() => router.push({
                  pathname: '/business/products',
                  params: {
                    products: JSON.stringify(myProducts),
                    businessId: myBusiness.id,
                    limit: String(productLimit),
                  },
                })}
                activeOpacity={0.8}
              >
                <View style={styles.manageAllInner}>
                  <View style={styles.manageAllLeft}>
                    <Ionicons name="grid-outline" size={18} color={colors.primary} />
                    <View>
                      <Text style={styles.manageAllTitle}>Manage All Products</Text>
                      <Text style={styles.manageAllSub}>{productCount} product{productCount !== 1 ? 's' : ''} · search, sort, bulk delete</Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </View>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* ── Free Plan Card ───────────────────────────────────────────────── */}
        <View style={styles.freePlanCard}>
          <LinearGradient
            colors={[colors.success + 'EE', colors.success]}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
            style={styles.freePlanGradient}
          >
            <Text style={{ fontSize: 26 }}>✅</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.freePlanTitle}>Free Plan — All Features</Text>
              <Text style={styles.freePlanSub}>200 products · Analytics · Offers · Verified badge</Text>
            </View>
          </LinearGradient>
        </View>

        {/* ── Reviews ─────────────────────────────────────────────────────── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Customer Reviews</Text>
          {reviews.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={{ fontSize: 36 }}>⭐</Text>
              <Text style={styles.emptyBoxTitle}>No reviews yet</Text>
              <Text style={styles.emptyBoxSub}>Reviews appear here once customers rate your shop.</Text>
            </View>
          ) : (
            <View style={styles.reviewList}>
              {reviews.slice(0, 5).map(review => (
                <View key={review.id} style={styles.reviewCard}>
                  <View style={styles.reviewHeader}>
                    <View style={styles.reviewAvatar}>
                      {review.profile?.avatar_url
                        ? <Image source={{ uri: review.profile.avatar_url }} style={styles.reviewAvatarImg} />
                        : <Text style={{ fontSize: 18 }}>👤</Text>
                      }
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.reviewName}>{review.profile?.full_name ?? 'Anonymous'}</Text>
                      <Text style={styles.reviewDate}>
                        {new Date(review.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </Text>
                    </View>
                    <View style={styles.reviewStars}>
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Ionicons key={i} name={i < review.rating ? 'star' : 'star-outline'} size={13}
                          color={i < review.rating ? '#F59E0B' : colors.border} />
                      ))}
                    </View>
                  </View>
                  {review.comment ? <Text style={styles.reviewComment}>{review.comment}</Text> : null}
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={{ height: 48 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },

  // ── Loading / empty ──────────────────────────────────────────────────────────
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xxl },
  loadingText: { fontSize: 14, color: colors.textMuted },
  emptyIconWrap: {
    width: 96, height: 96, borderRadius: 48,
    backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center',
  },
  emptyTitle: { ...typography.h2, color: colors.text },
  emptySub: { ...typography.body, color: colors.textMuted, textAlign: 'center', lineHeight: 22 },
  createBtn: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.primary, paddingHorizontal: spacing.xxl, paddingVertical: 14,
    borderRadius: borderRadius.full,
  },
  createBtnText: { fontSize: 15, fontWeight: '700', color: colors.white },

  // ── Hero ─────────────────────────────────────────────────────────────────────
  heroWrapper: { height: 210, position: 'relative' },
  coverPhoto: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  coverOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  heroContent: {
    flex: 1, padding: spacing.xl,
    justifyContent: 'space-between', paddingTop: spacing.xxl,
  },
  heroTop: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  logoWrap: {
    width: 68, height: 68, borderRadius: borderRadius.lg,
    borderWidth: 2.5, borderColor: 'rgba(255,255,255,0.5)',
    overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.15)',
  },
  logoImg: { width: '100%', height: '100%' },
  logoPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  heroMeta: { flex: 1, gap: 5 },
  heroNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroName: { fontSize: 20, fontWeight: '800', color: colors.white, flex: 1 },
  heroCity: { fontSize: 13, color: 'rgba(255,255,255,0.8)' },
  approvedBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
    backgroundColor: colors.successLight, paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: borderRadius.full,
  },
  approvedText: { fontSize: 11, fontWeight: '700', color: colors.success },
  pendingBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
    backgroundColor: colors.warningLight, paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: borderRadius.full,
  },
  pendingText: { fontSize: 11, fontWeight: '700', color: colors.warning },
  editProfileBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
    backgroundColor: colors.white, paddingHorizontal: spacing.lg, paddingVertical: 8,
    borderRadius: borderRadius.full,
  },
  editProfileTxt: { fontSize: 13, fontWeight: '700', color: colors.primary },

  // ── Promo banner ─────────────────────────────────────────────────────────────
  promoBanner: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.warning, paddingHorizontal: spacing.xl, paddingVertical: 10,
  },
  promoText: { flex: 1, fontSize: 13, fontWeight: '600', color: colors.white },
  promoEdit: { fontSize: 12, fontWeight: '700', color: colors.white, opacity: 0.85 },

  // ── Stats ────────────────────────────────────────────────────────────────────
  statsRow: {
    flexDirection: 'row', flexWrap: 'wrap',
    paddingHorizontal: spacing.xl, paddingTop: spacing.xl,
    gap: spacing.md,
  },
  statCard: {
    backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.xl,
    padding: spacing.lg, alignItems: 'center', gap: 4, ...shadows.sm,
  },
  statEmoji: { fontSize: 22 },
  statValue: { fontSize: 20, fontWeight: '800', color: colors.text },
  statLabel: { fontSize: 11, color: colors.textMuted, textAlign: 'center' },

  // ── Sections ─────────────────────────────────────────────────────────────────
  section: { paddingHorizontal: spacing.xl, marginTop: spacing.xl, gap: spacing.md },
  sectionTitle: { ...typography.h3, color: colors.text },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addProductPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.primary, paddingHorizontal: spacing.md, paddingVertical: 6,
    borderRadius: borderRadius.full,
  },
  addProductPillTxt: { fontSize: 12, fontWeight: '700', color: colors.white },

  // ── Quick actions ─────────────────────────────────────────────────────────────
  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  actionsGridWide: { flexWrap: 'nowrap' },
  actionCard: {
    backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.xl,
    padding: spacing.lg, alignItems: 'center', gap: spacing.sm, ...shadows.sm,
  },
  actionIconWrap: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { fontSize: 12, fontWeight: '600', color: colors.text, textAlign: 'center' },

  // ── Usage bar ─────────────────────────────────────────────────────────────────
  usageBar: { gap: 6 },
  usageBarMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  usageLabel: { fontSize: 12, color: colors.textMuted },
  limitTag: {
    fontSize: 11, fontWeight: '700', color: colors.error,
    backgroundColor: colors.errorLight, paddingHorizontal: 7, paddingVertical: 2,
    borderRadius: borderRadius.full,
  },
  warnTag: {
    fontSize: 11, fontWeight: '700', color: colors.warning,
    backgroundColor: colors.warningLight, paddingHorizontal: 7, paddingVertical: 2,
    borderRadius: borderRadius.full,
  },
  usageTrack: { height: 6, backgroundColor: colors.border, borderRadius: 3, overflow: 'hidden' },
  usageFill: { height: '100%', borderRadius: 3 },

  // ── Products (legacy row layout — kept in case any other screen reuses) ─────
  productList: { gap: spacing.md },
  productThumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  stockTxt: { fontSize: 11, fontWeight: '600' },

  // ── Products (vertical grid — current dashboard layout) ──────────────────────
  productGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  productCardGrid: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.xl,
    padding: spacing.sm,
    gap: spacing.sm,
    ...shadows.sm,
  },
  productThumbWrap: {
    position: 'relative',
    width: '100%',
    aspectRatio: 1,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  productThumbImg: { width: '100%', height: '100%' },
  pendingBadgeOverlay: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: 'rgba(245,158,11,0.95)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
  },
  pendingBadgeOverlayTxt: { fontSize: 10, fontWeight: '700', color: colors.white },
  productInfoGrid: { gap: 4, paddingHorizontal: 2 },
  productNameGrid: { fontSize: 13, fontWeight: '700', color: colors.text },
  productPriceGrid: { fontSize: 15, fontWeight: '800', color: colors.primary },
  stockPillGrid: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: borderRadius.full,
    marginTop: 2,
  },
  productActionsGrid: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: 2,
  },
  productBtnGrid: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 7,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primaryLight,
  },
  productBtnGridDanger: { backgroundColor: colors.errorLight },
  productBtnGridTxt: { fontSize: 11, fontWeight: '700', color: colors.primary },

  // ── Empty box ─────────────────────────────────────────────────────────────────
  emptyBox: {
    backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.xl,
    padding: spacing.xxl, alignItems: 'center', gap: spacing.md, ...shadows.sm,
  },
  emptyBoxTitle: { fontSize: 15, fontWeight: '600', color: colors.textSecondary },
  emptyBoxSub: { fontSize: 13, color: colors.textMuted, textAlign: 'center', lineHeight: 19 },
  addProductCta: {
    backgroundColor: colors.primaryLight, paddingHorizontal: spacing.xl, paddingVertical: 10,
    borderRadius: borderRadius.full, borderWidth: 1.5, borderColor: colors.primary,
  },
  addProductCtaTxt: { fontSize: 13, fontWeight: '700', color: colors.primary },

  // ── Manage all ────────────────────────────────────────────────────────────────
  manageAllBtn: {
    backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.xl,
    borderWidth: 1.5, borderColor: colors.primary + '40',
    overflow: 'hidden', ...shadows.sm,
  },
  manageAllInner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
  },
  manageAllLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  manageAllTitle: { fontSize: 14, fontWeight: '700', color: colors.primary },
  manageAllSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },

  // ── Free plan ─────────────────────────────────────────────────────────────────
  freePlanCard: {
    marginHorizontal: spacing.xl, marginTop: spacing.xl,
    borderRadius: borderRadius.xl, overflow: 'hidden', ...shadows.sm,
  },
  freePlanGradient: { flexDirection: 'row', alignItems: 'center', padding: spacing.xl, gap: spacing.lg },
  freePlanTitle: { fontSize: 14, fontWeight: '800', color: colors.white },
  freePlanSub: { fontSize: 11, color: 'rgba(255,255,255,0.88)', lineHeight: 17 },

  // ── Reviews ──────────────────────────────────────────────────────────────────
  reviewList: { gap: spacing.md },
  reviewCard: {
    backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.xl,
    padding: spacing.lg, gap: spacing.md, ...shadows.sm,
  },
  reviewHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  reviewAvatar: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  reviewAvatarImg: { width: '100%', height: '100%' },
  reviewName: { fontSize: 13, fontWeight: '700', color: colors.text },
  reviewDate: { fontSize: 11, color: colors.textMuted },
  reviewStars: { flexDirection: 'row', gap: 2 },
  reviewComment: { fontSize: 13, color: colors.textSecondary, lineHeight: 20 },

  // ── Promotion Modal ───────────────────────────────────────────────────────────
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: borderRadius.xxl, borderTopRightRadius: borderRadius.xxl,
    padding: spacing.xl, paddingBottom: 40, gap: spacing.lg,
  },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center' },
  modalTitle: { ...typography.h3, color: colors.text },
  modalSub: { fontSize: 13, color: colors.textMuted, marginTop: -spacing.sm, lineHeight: 20 },
  promoInput: {
    borderWidth: 1.5, borderColor: colors.border, borderRadius: borderRadius.lg,
    padding: spacing.lg, fontSize: 14, color: colors.text,
    textAlignVertical: 'top', minHeight: 80,
  },
  promoCharCount: { fontSize: 11, color: colors.textMuted, textAlign: 'right', marginTop: -spacing.sm },
  modalActions: { flexDirection: 'row', gap: spacing.sm },
  modalCancelBtn: {
    flex: 1, paddingVertical: 13, borderRadius: borderRadius.lg,
    backgroundColor: colors.surface, alignItems: 'center',
  },
  modalCancelTxt: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  modalClearBtn: {
    flex: 1, paddingVertical: 13, borderRadius: borderRadius.lg,
    backgroundColor: colors.errorLight, alignItems: 'center',
  },
  modalClearTxt: { fontSize: 14, fontWeight: '600', color: colors.error },
  modalSaveBtn: {
    flex: 2, paddingVertical: 13, borderRadius: borderRadius.lg,
    backgroundColor: colors.primary, alignItems: 'center',
  },
  modalSaveTxt: { fontSize: 14, fontWeight: '700', color: colors.white },
});
