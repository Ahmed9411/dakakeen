import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  Linking,
  Share,
  Platform,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, router, Stack } from 'expo-router';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { CATEGORIES } from '../../src/constants/categories';
import { ProductCard } from '../../src/components/ProductCard';
import { StarRating } from '../../src/components/StarRating';
import { Badge } from '../../src/components/ui/Badge';
import { Skeleton } from '../../src/components/Skeleton';
import { getBusiness, getBusinessProducts } from '../../src/services/api';
import type { Business, Product } from '../../src/types';

function ShopDetailSkeleton() {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} showsVerticalScrollIndicator={false}>
      <Skeleton width="100%" height={240} borderRadius={0} />
      <View style={{ margin: spacing.xl, marginTop: -32 }}>
        <View style={{ backgroundColor: colors.white, borderRadius: borderRadius.xxl, padding: spacing.xl, gap: spacing.lg, ...shadows.md }}>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <Skeleton width={72} height={72} borderRadius={borderRadius.lg} />
            <View style={{ flex: 1, gap: spacing.sm }}>
              <Skeleton height={16} width="70%" borderRadius={6} />
              <Skeleton height={12} width="45%" borderRadius={5} />
              <Skeleton height={11} width="55%" borderRadius={5} />
            </View>
          </View>
          <Skeleton height={13} width="100%" borderRadius={5} />
          <Skeleton height={13} width="80%" borderRadius={5} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginHorizontal: spacing.xl, marginBottom: spacing.xl }}>
        <Skeleton height={46} width={120} borderRadius={borderRadius.lg} />
        <Skeleton height={46} width={90} borderRadius={borderRadius.lg} />
        <Skeleton height={46} width={110} borderRadius={borderRadius.lg} />
      </View>
    </ScrollView>
  );
}

export default function ShopDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [isFavorited, setIsFavorited] = useState(false);
  const [business, setBusiness] = useState<Business | null>(null);
  const [shopProducts, setShopProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const contentOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!id) return;
    Promise.all([getBusiness(id), getBusinessProducts(id)]).then(([bizRes, productsRes]) => {
      setBusiness(bizRes.data);
      setShopProducts(productsRes.data);
      setLoading(false);
      Animated.timing(contentOpacity, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    });
  }, [id]);

  if (loading) {
    return (
      <>
        <Stack.Screen options={{ title: '' }} />
        <ShopDetailSkeleton />
      </>
    );
  }

  if (!business) {
    return (
      <View style={styles.notFound}>
        <Ionicons name="storefront-outline" size={48} color={colors.border} />
        <Text style={styles.notFoundText}>Business not found</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const category = CATEGORIES.find(c => c.id === business.category_id);

  const openWhatsApp = () => {
    if (business.whatsapp) {
      const num = business.whatsapp.replace(/\D/g, '');
      Linking.openURL(`https://wa.me/${num}`);
    }
  };

  const callShop = () => {
    if (business.phone) Linking.openURL(`tel:${business.phone}`);
  };

  const openMaps = () => {
    if (business.latitude && business.longitude) {
      const url = Platform.OS === 'ios'
        ? `maps:?q=${business.shop_name}&ll=${business.latitude},${business.longitude}`
        : `geo:${business.latitude},${business.longitude}?q=${business.shop_name}`;
      Linking.openURL(url);
    } else if (business.address) {
      const encoded = encodeURIComponent(business.address);
      Linking.openURL(`https://maps.google.com/?q=${encoded}`);
    }
  };

  const shareShop = () => {
    Share.share({
      title: business.shop_name,
      message: `Check out ${business.shop_name} on Dakakeen! ${business.city}, ${business.country}`,
    });
  };

  const getDayName = (): keyof NonNullable<typeof business.opening_hours> => {
    const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;
    return days[new Date().getDay()];
  };

  const todayHours = business.opening_hours?.[getDayName()];
  const isOpenNow = todayHours && !todayHours.closed;

  return (
    <>
      <Stack.Screen
        options={{
          title: '',
          headerTransparent: true,
          headerRight: () => (
            <View style={styles.headerActions}>
              <TouchableOpacity onPress={() => setIsFavorited(v => !v)} style={styles.headerBtn}>
                <Ionicons
                  name={isFavorited ? 'heart' : 'heart-outline'}
                  size={22}
                  color={isFavorited ? colors.error : colors.text}
                />
              </TouchableOpacity>
              <TouchableOpacity onPress={shareShop} style={styles.headerBtn}>
                <Ionicons name="share-outline" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>
          ),
        }}
      />
      <Animated.ScrollView
        style={[styles.root, { opacity: contentOpacity }]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Cover image ────────────────────────────────────────────────── */}
        <View style={styles.coverContainer}>
          <Image
            source={{ uri: business.cover_url ?? business.logo_url }}
            style={styles.cover}
            resizeMode="cover"
          />
          <View style={styles.coverOverlay} />
        </View>

        {/* ── Shop info card (overlaps cover) ────────────────────────────── */}
        <View style={styles.infoCard}>
          <View style={styles.shopHeader}>
            <Image
              source={{ uri: business.logo_url ?? business.cover_url }}
              style={styles.shopLogo}
            />
            <View style={styles.shopHeaderText}>
              <View style={styles.shopNameRow}>
                <Text style={styles.shopName} numberOfLines={2}>{business.shop_name}</Text>
                {business.is_verified && (
                  <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
                )}
              </View>
              {category && (
                <Text style={styles.categoryName}>{category.icon} {category.name}</Text>
              )}
              <StarRating rating={business.rating} reviewCount={business.review_count} size={12} />
            </View>
          </View>

          {/* Status badges */}
          <View style={styles.badges}>
            {business.is_featured && <Badge label="⭐ Featured" variant="warning" />}
            {business.delivery_available && <Badge label="🚴 Delivery" variant="success" />}
            {isOpenNow !== undefined && (
              isOpenNow
                ? <Badge label="Open Now" variant="success" dot />
                : <Badge label="Closed" variant="error" />
            )}
          </View>

          {/* Description */}
          {business.description ? (
            <Text style={styles.description}>{business.description}</Text>
          ) : null}

          {/* Location row */}
          <TouchableOpacity style={styles.infoRow} onPress={openMaps} activeOpacity={0.8}>
            <View style={styles.infoIcon}>
              <Ionicons name="location" size={16} color={colors.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.infoMain}>{business.city}, {business.country}</Text>
              {business.address && (
                <Text style={styles.infoSub} numberOfLines={1}>{business.address}</Text>
              )}
            </View>
            <Ionicons name="open-outline" size={14} color={colors.textMuted} />
          </TouchableOpacity>

          {/* Hours row */}
          {todayHours && (
            <View style={styles.infoRow}>
              <View style={styles.infoIcon}>
                <Ionicons name="time-outline" size={16} color={colors.primary} />
              </View>
              <Text style={styles.infoMain}>
                {todayHours.closed ? 'Closed today' : `Today: ${todayHours.open} – ${todayHours.close}`}
              </Text>
            </View>
          )}
        </View>

        {/* ── Action buttons ─────────────────────────────────────────────── */}
        <View style={styles.actions}>
          {business.whatsapp && (
            <TouchableOpacity style={[styles.actionBtn, styles.whatsappBtn]} onPress={openWhatsApp} activeOpacity={0.85}>
              <Ionicons name="logo-whatsapp" size={18} color={colors.white} />
              <Text style={styles.actionBtnTxt}>WhatsApp</Text>
            </TouchableOpacity>
          )}
          {business.phone && (
            <TouchableOpacity style={[styles.actionBtn, styles.outlineBtn]} onPress={callShop} activeOpacity={0.85}>
              <Ionicons name="call-outline" size={18} color={colors.primary} />
              <Text style={[styles.actionBtnTxt, { color: colors.primary }]}>Call</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={[styles.actionBtn, styles.outlineBtn]} onPress={openMaps} activeOpacity={0.85}>
            <Ionicons name="map-outline" size={18} color={colors.primary} />
            <Text style={[styles.actionBtnTxt, { color: colors.primary }]}>Directions</Text>
          </TouchableOpacity>
        </View>

        {/* ── Social links ────────────────────────────────────────────────── */}
        {business.social_links && (
          <View style={styles.socialSection}>
            <Text style={styles.sectionTitle}>Follow Us</Text>
            <View style={styles.socialRow}>
              {business.social_links.instagram && (
                <TouchableOpacity
                  style={styles.socialBtn}
                  onPress={() => Linking.openURL(`https://instagram.com/${business.social_links!.instagram}`)}
                  activeOpacity={0.8}
                >
                  <Text style={{ fontSize: 16 }}>📷</Text>
                  <Text style={styles.socialBtnTxt}>Instagram</Text>
                </TouchableOpacity>
              )}
              {business.social_links.facebook && (
                <TouchableOpacity
                  style={styles.socialBtn}
                  onPress={() => Linking.openURL(`https://facebook.com/${business.social_links!.facebook}`)}
                  activeOpacity={0.8}
                >
                  <Text style={{ fontSize: 16 }}>👥</Text>
                  <Text style={styles.socialBtnTxt}>Facebook</Text>
                </TouchableOpacity>
              )}
              {business.social_links.tiktok && (
                <TouchableOpacity
                  style={styles.socialBtn}
                  onPress={() => Linking.openURL(`https://tiktok.com/@${business.social_links!.tiktok}`)}
                  activeOpacity={0.8}
                >
                  <Text style={{ fontSize: 16 }}>🎵</Text>
                  <Text style={styles.socialBtnTxt}>TikTok</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* ── Products ───────────────────────────────────────────────────── */}
        {shopProducts.length > 0 && (
          <View style={styles.productsSection}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Products & Services</Text>
              <Text style={styles.productCount}>{shopProducts.length} items</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: spacing.xl, gap: spacing.md }}
            >
              {shopProducts.map((p, i) => (
                <ProductCard key={p.id} product={p} index={i} />
              ))}
            </ScrollView>
          </View>
        )}

        {/* ── Reviews overview ───────────────────────────────────────────── */}
        <View style={styles.reviewsSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Reviews</Text>
            <TouchableOpacity style={styles.addReviewBtn}>
              <Ionicons name="star-outline" size={13} color={colors.primary} />
              <Text style={styles.addReviewTxt}>Write Review</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.ratingRow}>
            <Text style={styles.ratingBig}>{business.rating.toFixed(1)}</Text>
            <View style={{ gap: 4 }}>
              <StarRating rating={business.rating} reviewCount={business.review_count} size={14} />
              <Text style={styles.ratingNote}>{business.review_count} reviews</Text>
            </View>
          </View>
          <View style={styles.reviewPlaceholder}>
            <Ionicons name="chatbubble-ellipses-outline" size={28} color={colors.border} />
            <Text style={styles.reviewPlaceholderTxt}>No reviews yet</Text>
          </View>
        </View>

        {/* ── Report ─────────────────────────────────────────────────────── */}
        <TouchableOpacity style={styles.reportBtn}>
          <Ionicons name="flag-outline" size={13} color={colors.textMuted} />
          <Text style={styles.reportTxt}>Report this business</Text>
        </TouchableOpacity>

        <View style={{ height: 48 }} />
      </Animated.ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  notFound: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, backgroundColor: colors.background },
  notFoundText: { ...typography.h3, color: colors.text },
  backBtn: {
    paddingHorizontal: spacing.xl, paddingVertical: spacing.md,
    backgroundColor: colors.primary, borderRadius: borderRadius.lg, marginTop: spacing.sm,
  },
  backBtnText: { fontSize: 14, fontWeight: '700', color: colors.white },
  headerActions: { flexDirection: 'row', gap: spacing.xs },
  headerBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: colors.white,
    alignItems: 'center', justifyContent: 'center',
    ...shadows.sm,
  },

  // Cover
  coverContainer: { height: 240, position: 'relative' },
  cover: { width: '100%', height: '100%', backgroundColor: colors.surface },
  coverOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.18)' },

  // Info card
  infoCard: {
    margin: spacing.xl,
    marginTop: -32,
    backgroundColor: colors.white,
    borderRadius: borderRadius.xxl,
    padding: spacing.xl,
    gap: spacing.lg,
    ...shadows.lg,
  },
  shopHeader: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  shopLogo: { width: 72, height: 72, borderRadius: borderRadius.lg, backgroundColor: colors.surface },
  shopHeaderText: { flex: 1, gap: spacing.xs },
  shopNameRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  shopName: { ...typography.h3, color: colors.text, flex: 1 },
  categoryName: { fontSize: 12, color: colors.textSecondary, fontWeight: '500' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  description: { fontSize: 14, color: colors.textSecondary, lineHeight: 22 },
  infoRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surface, padding: spacing.md, borderRadius: borderRadius.lg,
  },
  infoIcon: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.primaryLight,
    alignItems: 'center', justifyContent: 'center',
  },
  infoMain: { fontSize: 14, fontWeight: '600', color: colors.text },
  infoSub: { fontSize: 12, color: colors.textMuted },

  // Actions
  actions: {
    flexDirection: 'row',
    marginHorizontal: spacing.xl,
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 5, paddingVertical: 12,
    borderRadius: borderRadius.lg,
  },
  actionBtnTxt: { fontSize: 13, fontWeight: '700', color: colors.white },
  whatsappBtn: { backgroundColor: colors.whatsapp },
  outlineBtn: {
    backgroundColor: colors.primaryLight,
    borderWidth: 1.5, borderColor: colors.primary,
  },

  // Social
  socialSection: { marginHorizontal: spacing.xl, marginBottom: spacing.xl, gap: spacing.md },
  socialRow: { flexDirection: 'row', gap: spacing.sm },
  socialBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 10, backgroundColor: colors.surface,
    borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border,
  },
  socialBtnTxt: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },

  // Products
  productsSection: { marginBottom: spacing.xl, gap: spacing.md },
  sectionHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.xl,
  },
  sectionTitle: { ...typography.h4, color: colors.text },
  productCount: { fontSize: 12, color: colors.textMuted },

  // Reviews
  reviewsSection: {
    marginHorizontal: spacing.xl, marginBottom: spacing.xl,
    backgroundColor: colors.white,
    borderRadius: borderRadius.xl, padding: spacing.xl,
    gap: spacing.lg,
    borderWidth: 1, borderColor: colors.border,
  },
  addReviewBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.md, paddingVertical: 5,
    borderRadius: borderRadius.full,
  },
  addReviewTxt: { fontSize: 12, fontWeight: '600', color: colors.primary },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl },
  ratingBig: { fontSize: 44, fontWeight: '800', color: colors.text },
  ratingNote: { fontSize: 12, color: colors.textMuted },
  reviewPlaceholder: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md },
  reviewPlaceholderTxt: { fontSize: 13, color: colors.textMuted },

  // Report
  reportBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 4, marginBottom: spacing.xl,
  },
  reportTxt: { fontSize: 12, color: colors.textMuted },
});
