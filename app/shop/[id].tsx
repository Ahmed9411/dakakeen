import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  Linking,
  Share,
  Animated,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, router, Stack } from 'expo-router';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { CATEGORIES } from '../../src/constants/categories';
import { ProductCard } from '../../src/components/ProductCard';
import { StarRating } from '../../src/components/StarRating';
import { Badge } from '../../src/components/ui/Badge';
import { Skeleton } from '../../src/components/Skeleton';
import {
  getBusiness,
  getBusinessProducts,
  getReviews,
  createReview,
  createReport,
  trackBusinessView,
  trackWhatsAppClick,
  getFavorites,
  toggleFavoriteShop,
} from '../../src/services/api';
import { openDirectionsToBusiness, openWhatsAppForShop } from '../../src/utils/links';
import { getOrCreateConversation } from '../../src/services/messaging';
import { supabase, isSupabaseConfigured } from '../../src/lib/supabase';
import { useAuth } from '../../src/contexts/AuthContext';
import type { Business, Product, Review } from '../../src/types';

const REPORT_REASONS = [
  'Fake or scam business',
  'Offensive content',
  'Wrong category',
  'Closed / no longer operating',
  'Duplicate listing',
  'Other',
];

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

function ReviewItem({ review }: { review: Review }) {
  const initials = review.profile?.full_name
    ?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() ?? 'U';
  const date = new Date(review.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <View style={rstyles.reviewItem}>
      <View style={rstyles.reviewHeader}>
        <View style={rstyles.reviewAvatar}>
          {review.profile?.avatar_url
            ? <Image source={{ uri: review.profile.avatar_url }} style={rstyles.avatarImg} />
            : <Text style={rstyles.avatarInitials}>{initials}</Text>
          }
        </View>
        <View style={{ flex: 1 }}>
          <Text style={rstyles.reviewerName}>{review.profile?.full_name ?? 'Customer'}</Text>
          <Text style={rstyles.reviewDate}>{date}</Text>
        </View>
        <StarRating rating={review.rating} size={12} />
      </View>
      {review.comment ? (
        <Text style={rstyles.reviewComment}>{review.comment}</Text>
      ) : null}
    </View>
  );
}

const rstyles = StyleSheet.create({
  reviewItem: {
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  reviewHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  reviewAvatar: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: colors.primaryLight,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  avatarImg: { width: 36, height: 36 },
  avatarInitials: { fontSize: 13, fontWeight: '700', color: colors.primary },
  reviewerName: { fontSize: 13, fontWeight: '700', color: colors.text },
  reviewDate: { fontSize: 11, color: colors.textMuted },
  reviewComment: { fontSize: 13, color: colors.textSecondary, lineHeight: 20 },
});

export default function ShopDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [isFavorited, setIsFavorited] = useState(false);
  const [business, setBusiness] = useState<Business | null>(null);
  const [shopProducts, setShopProducts] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);

  // Review modal
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Report modal
  const [showReportModal, setShowReportModal] = useState(false);
  const [selectedReason, setSelectedReason] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const contentOpacity = useRef(new Animated.Value(0)).current;

  const loadReviews = useCallback(async () => {
    if (!id) return;
    const { data } = await getReviews(id);
    setReviews(data);
  }, [id]);

  // Latest-callback ref so the realtime effect below doesn't depend on
  // loadReviews and re-subscribe whenever it changes.
  const loadReviewsRef = useRef(loadReviews);
  useEffect(() => { loadReviewsRef.current = loadReviews; }, [loadReviews]);

  useEffect(() => {
    if (!id) return;
    Promise.all([getBusiness(id), getBusinessProducts(id), getReviews(id)]).then(
      ([bizRes, productsRes, reviewsRes]) => {
        setBusiness(bizRes.data);
        setShopProducts(productsRes.data);
        setReviews(reviewsRes.data);
        setLoading(false);
        Animated.timing(contentOpacity, { toValue: 1, duration: 300, useNativeDriver: true }).start();
        // Fire-and-forget analytics
        trackBusinessView(id);
      },
    );
  }, [id]);

  // Initialise the heart icon from the user's actual followed shops.
  useEffect(() => {
    if (!user || !id) { setIsFavorited(false); return; }
    getFavorites(user.id).then(({ shopIds }) => {
      setIsFavorited(shopIds.includes(id));
    });
  }, [user, id]);

  // Realtime: keep the heart in sync when the same user follows/unfollows
  // this shop from elsewhere (other device or favorites tab).
  useEffect(() => {
    if (!isSupabaseConfigured || !user || !id) return;
    const channelName = `shop-fav-${user.id}-${id}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'favorites',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          getFavorites(user.id).then(({ shopIds }) => {
            setIsFavorited(shopIds.includes(id));
          });
        },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, id]);

  // Realtime: keep reviews in sync when any user posts/edits/deletes one
  // for this business. Requires the reviews table to be in the
  // supabase_realtime publication (see migration 009).
  useEffect(() => {
    if (!isSupabaseConfigured || !id) return;
    const channelName = `reviews-${id}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'reviews',
          filter: `business_id=eq.${id}`,
        },
        () => { loadReviewsRef.current(); },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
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
    if (openWhatsAppForShop(business.shop_name, business.whatsapp)) {
      trackWhatsAppClick(business.id);
    }
  };

  // Open (or resume) in-app chat with the shop owner. Shop-level chat
  // — no product context. The buyer can attach a product later by
  // navigating from a product page (which creates a separate thread).
  const messageSeller = async () => {
    if (!user) {
      Alert.alert('Sign in required', 'Please sign in to message this shop.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign In', onPress: () => router.push('/(auth)/login') },
      ]);
      return;
    }
    if (!business.owner_id) {
      Alert.alert('Unable to message', "This shop has no owner on file.");
      return;
    }
    if (business.owner_id === user.id) {
      Alert.alert('That’s you', 'You can’t message your own shop.');
      return;
    }
    const { data: conv, error } = await getOrCreateConversation({
      sellerId:   business.owner_id,
      businessId: business.id,
    });
    if (error || !conv) {
      const msg = (error as any)?.message ?? 'Could not open the chat. Please try again.';
      console.warn('[shop] getOrCreateConversation failed:', error);
      Alert.alert('Error', msg);
      return;
    }
    router.push(`/messages/${conv.id}`);
  };

  const callShop = () => {
    if (business.phone) Linking.openURL(`tel:${business.phone}`);
  };

  // Opens the device's map app with driving directions from the user's
  // current location to this shop. See src/utils/links.ts for fallback order.
  const openMaps = () => openDirectionsToBusiness(business);

  const shareShop = () => {
    Share.share({
      title: business.shop_name,
      message: `Check out ${business.shop_name} on Dakakeen!\n${business.city}, ${business.country}\n\nFind Sudanese businesses near you: dakakeen.app/shop/${business.id}`,
    });
  };

  const getDayName = (): keyof NonNullable<typeof business.opening_hours> => {
    const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;
    return days[new Date().getDay()];
  };

  const todayHours = business.opening_hours?.[getDayName()];
  const isOpenNow = todayHours && !todayHours.closed;

  // Promotion active?
  const hasActivePromotion =
    business.promotion_text &&
    (!business.promotion_expires_at || new Date(business.promotion_expires_at) > new Date());

  const submitReview = async () => {
    if (!user) {
      Alert.alert('Sign in required', 'Please sign in to write a review.');
      return;
    }
    if (reviewRating === 0) {
      Alert.alert('Rating required', 'Please select a star rating.');
      return;
    }
    setSubmittingReview(true);
    const { data, error } = await createReview(business.id, reviewRating, reviewComment);
    setSubmittingReview(false);
    if (error) {
      Alert.alert('Error', 'Could not submit review. Please try again.');
      return;
    }
    if (data) {
      setReviews(prev => [data, ...prev.filter(r => r.user_id !== user.id)]);
      setBusiness(prev =>
        prev
          ? { ...prev, rating: data.rating, review_count: prev.review_count + 1 }
          : prev,
      );
    }
    setShowReviewModal(false);
    setReviewRating(0);
    setReviewComment('');
  };

  const submitReport = async () => {
    if (!selectedReason) {
      Alert.alert('Select a reason', 'Please select a reason for reporting.');
      return;
    }
    setSubmittingReport(true);
    await createReport(business.id, null, selectedReason);
    setSubmittingReport(false);
    setShowReportModal(false);
    setSelectedReason('');
    Alert.alert('Report submitted', 'Thank you. Our team will review this business.');
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: '',
          headerTransparent: true,
          headerRight: () => (
            <View style={styles.headerActions}>
              <TouchableOpacity
                onPress={() => {
                  if (!user) {
                    Alert.alert('Sign in', 'Please sign in to follow shops.');
                    return;
                  }
                  if (!id) return;
                  const next = !isFavorited;
                  setIsFavorited(next); // optimistic
                  toggleFavoriteShop(user.id, id, next);
                }}
                style={styles.headerBtn}
              >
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

      {/* ── Write Review Modal ───────────────────────────────────────────── */}
      <Modal visible={showReviewModal} transparent animationType="slide" onRequestClose={() => setShowReviewModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Write a Review</Text>
            <Text style={styles.modalSub}>Share your experience with {business.shop_name}</Text>

            {/* Star picker */}
            <View style={styles.starPicker}>
              {[1, 2, 3, 4, 5].map(star => (
                <TouchableOpacity key={star} onPress={() => setReviewRating(star)} activeOpacity={0.7}>
                  <Ionicons
                    name={star <= reviewRating ? 'star' : 'star-outline'}
                    size={36}
                    color={star <= reviewRating ? '#F59E0B' : colors.border}
                  />
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={styles.reviewInput}
              placeholder="Tell others about your experience... (optional)"
              placeholderTextColor={colors.textMuted}
              multiline
              numberOfLines={4}
              value={reviewComment}
              onChangeText={setReviewComment}
              maxLength={500}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowReviewModal(false)}>
                <Text style={styles.modalCancelTxt}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmitBtn, submittingReview && { opacity: 0.6 }]}
                onPress={submitReview}
                disabled={submittingReview}
              >
                {submittingReview
                  ? <ActivityIndicator size="small" color={colors.white} />
                  : <Text style={styles.modalSubmitTxt}>Submit</Text>
                }
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Report Modal ─────────────────────────────────────────────────── */}
      <Modal visible={showReportModal} transparent animationType="slide" onRequestClose={() => setShowReportModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Report Business</Text>
            <Text style={styles.modalSub}>Select the reason for reporting</Text>

            <View style={styles.reasonList}>
              {REPORT_REASONS.map(reason => (
                <TouchableOpacity
                  key={reason}
                  style={[styles.reasonItem, selectedReason === reason && styles.reasonItemActive]}
                  onPress={() => setSelectedReason(reason)}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={selectedReason === reason ? 'radio-button-on' : 'radio-button-off'}
                    size={18}
                    color={selectedReason === reason ? colors.primary : colors.border}
                  />
                  <Text style={[styles.reasonText, selectedReason === reason && styles.reasonTextActive]}>
                    {reason}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowReportModal(false)}>
                <Text style={styles.modalCancelTxt}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmitBtn, { backgroundColor: colors.error }, submittingReport && { opacity: 0.6 }]}
                onPress={submitReport}
                disabled={submittingReport}
              >
                {submittingReport
                  ? <ActivityIndicator size="small" color={colors.white} />
                  : <Text style={styles.modalSubmitTxt}>Report</Text>
                }
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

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

        {/* ── Promotion banner ────────────────────────────────────────────── */}
        {hasActivePromotion && (
          <View style={styles.promoBanner}>
            <Ionicons name="pricetag" size={16} color={colors.white} />
            <Text style={styles.promoText}>{business.promotion_text}</Text>
          </View>
        )}

        {/* ── Shop info card (overlaps cover) ────────────────────────────── */}
        <View style={[styles.infoCard, hasActivePromotion && { marginTop: 0 }]}>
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
          {/* In-app chat — always available, doesn't need a phone number on file */}
          <TouchableOpacity
            style={[styles.actionBtn, styles.messageBtn]}
            onPress={messageSeller}
            activeOpacity={0.85}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.white} />
            <Text style={styles.actionBtnTxt}>Message</Text>
          </TouchableOpacity>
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

        {/* ── Reviews ────────────────────────────────────────────────────── */}
        <View style={styles.reviewsSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Reviews</Text>
            <TouchableOpacity style={styles.addReviewBtn} onPress={() => setShowReviewModal(true)}>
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

          {reviews.length === 0 ? (
            <View style={styles.reviewPlaceholder}>
              <Ionicons name="chatbubble-ellipses-outline" size={28} color={colors.border} />
              <Text style={styles.reviewPlaceholderTxt}>No reviews yet — be the first!</Text>
            </View>
          ) : (
            <View style={{ gap: 0 }}>
              {reviews.slice(0, 5).map(review => (
                <ReviewItem key={review.id} review={review} />
              ))}
              {reviews.length > 5 && (
                <Text style={styles.moreReviews}>+{reviews.length - 5} more reviews</Text>
              )}
            </View>
          )}
        </View>

        {/* ── Report ─────────────────────────────────────────────────────── */}
        <TouchableOpacity style={styles.reportBtn} onPress={() => setShowReportModal(true)}>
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

  // Promotion banner
  promoBanner: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl, paddingVertical: 10,
  },
  promoText: { fontSize: 14, fontWeight: '700', color: colors.white, flex: 1 },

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
  messageBtn: { backgroundColor: '#3B6AFF' },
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
  moreReviews: {
    fontSize: 13, color: colors.primary, fontWeight: '600',
    textAlign: 'center', paddingTop: spacing.md,
  },

  // Report
  reportBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 4, marginBottom: spacing.xl,
  },
  reportTxt: { fontSize: 12, color: colors.textMuted },

  // Modal shared
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: borderRadius.xxl,
    borderTopRightRadius: borderRadius.xxl,
    padding: spacing.xl,
    paddingBottom: 40,
    gap: spacing.lg,
  },
  modalHandle: {
    width: 40, height: 4, borderRadius: 2,
    backgroundColor: colors.border, alignSelf: 'center', marginBottom: spacing.sm,
  },
  modalTitle: { ...typography.h3, color: colors.text },
  modalSub: { fontSize: 13, color: colors.textMuted, marginTop: -spacing.sm },

  // Review modal
  starPicker: {
    flexDirection: 'row', justifyContent: 'center', gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  reviewInput: {
    borderWidth: 1.5, borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    fontSize: 14, color: colors.text,
    textAlignVertical: 'top',
    minHeight: 96,
  },
  modalActions: { flexDirection: 'row', gap: spacing.md },
  modalCancelBtn: {
    flex: 1, paddingVertical: 13,
    borderRadius: borderRadius.lg,
    backgroundColor: colors.surface, alignItems: 'center',
  },
  modalCancelTxt: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  modalSubmitBtn: {
    flex: 2, paddingVertical: 13,
    borderRadius: borderRadius.lg,
    backgroundColor: colors.primary, alignItems: 'center',
  },
  modalSubmitTxt: { fontSize: 14, fontWeight: '700', color: colors.white },

  // Report modal
  reasonList: { gap: spacing.sm },
  reasonItem: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingVertical: 12, paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.lg, borderWidth: 1.5, borderColor: colors.border,
  },
  reasonItemActive: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  reasonText: { fontSize: 14, color: colors.text },
  reasonTextActive: { color: colors.primary, fontWeight: '600' },
});
