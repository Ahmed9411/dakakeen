import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  TextInput,
  Linking,
  Share,
  Animated,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  FlatList,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, router, Stack } from 'expo-router';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { CATEGORIES, CURRENCIES } from '../../src/constants/categories';
import { ProductCard } from '../../src/components/ProductCard';
import { Badge } from '../../src/components/ui/Badge';
import { Skeleton } from '../../src/components/Skeleton';
import {
  getProduct,
  getSimilarProducts,
  getProductComments,
  getMyCommentLikes,
  addProductComment,
  deleteProductComment,
  toggleCommentLike,
  getFavorites,
  toggleFavoriteProduct,
} from '../../src/services/api';
import { supabase, isSupabaseConfigured } from '../../src/lib/supabase';
import { useAuth } from '../../src/contexts/AuthContext';
import { openDirectionsToBusiness, openWhatsAppForProduct } from '../../src/utils/links';
import { getOrCreateConversation } from '../../src/services/messaging';
import type { Product, ProductComment } from '../../src/types';

// ── Helpers ──────────────────────────────────────────────────────────────────

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1)   return 'now';
  if (mins < 60)  return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)   return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7)   return `${days}d`;
  return new Date(dateStr).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

// ── CommentItem ───────────────────────────────────────────────────────────────

interface CommentItemProps {
  comment: ProductComment;
  userId?: string;
  likedIds: Set<string>;
  depth?: number;
  onLike: (c: ProductComment) => void;
  onReply: (c: ProductComment) => void;
  onDelete: (c: ProductComment) => void;
}

function CommentItem({
  comment, userId, likedIds, depth = 0, onLike, onReply, onDelete,
}: CommentItemProps) {
  const isLiked = likedIds.has(comment.id);
  const isOwn   = userId === comment.user_id;

  return (
    <View style={depth > 0 ? styles.replyWrap : undefined}>
      <View style={styles.commentRow}>
        {/* Thread line for replies */}
        {depth > 0 && <View style={styles.threadLine} />}

        {/* Avatar */}
        <View style={styles.commentAvatar}>
          {comment.profile?.avatar_url ? (
            <Image source={{ uri: comment.profile.avatar_url }} style={styles.commentAvatarImg} />
          ) : (
            <Text style={{ fontSize: 16 }}>👤</Text>
          )}
        </View>

        {/* Bubble */}
        <View style={styles.commentBubble}>
          {/* Name + time */}
          <View style={styles.commentMeta}>
            <Text style={styles.commentAuthor} numberOfLines={1}>
              {comment.profile?.full_name ?? 'User'}
            </Text>
            <Text style={styles.commentTime}>{timeAgo(comment.created_at)}</Text>
          </View>

          {/* Body */}
          <Text style={styles.commentText}>{comment.body}</Text>

          {/* Actions */}
          <View style={styles.commentActions}>
            <TouchableOpacity style={styles.commentAction} onPress={() => onLike(comment)}>
              <Ionicons
                name={isLiked ? 'heart' : 'heart-outline'}
                size={13}
                color={isLiked ? colors.error : colors.textMuted}
              />
              {comment.like_count > 0 && (
                <Text style={[styles.commentActionTxt, isLiked && { color: colors.error }]}>
                  {comment.like_count}
                </Text>
              )}
            </TouchableOpacity>

            {depth === 0 && (
              <TouchableOpacity style={styles.commentAction} onPress={() => onReply(comment)}>
                <Ionicons name="chatbubble-outline" size={13} color={colors.textMuted} />
                <Text style={styles.commentActionTxt}>Reply</Text>
              </TouchableOpacity>
            )}

            {isOwn && (
              <TouchableOpacity style={styles.commentAction} onPress={() => onDelete(comment)}>
                <Ionicons name="trash-outline" size={13} color={colors.error} />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>

      {/* Nested replies */}
      {comment.replies?.map(reply => (
        <CommentItem
          key={reply.id}
          comment={reply}
          userId={userId}
          likedIds={likedIds}
          depth={1}
          onLike={onLike}
          onReply={() => onReply(comment)} // reply-to-reply goes to parent
          onDelete={onDelete}
        />
      ))}
    </View>
  );
}

// ── Skeleton ──────────────────────────────────────────────────────────────────

function ProductDetailSkeleton() {
  const { width: winWidth } = useWindowDimensions();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      showsVerticalScrollIndicator={false}
    >
      <Skeleton width={winWidth} height={340} borderRadius={0} />
      <View style={{ padding: spacing.xl, gap: spacing.lg }}>
        <Skeleton height={13} width="35%" borderRadius={6} />
        <Skeleton height={22} width="80%" borderRadius={6} />
        <Skeleton height={30} width="40%" borderRadius={6} />
        <View style={{ height: 1, backgroundColor: colors.border }} />
        <Skeleton height={14} width="100%" borderRadius={5} />
        <Skeleton height={14} width="90%"  borderRadius={5} />
        <Skeleton height={14} width="70%"  borderRadius={5} />
      </View>
    </ScrollView>
  );
}

// ── Screen ────────────────────────────────────────────────────────────────────

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  // Live window width — pages re-measure on rotate / split-screen / web resize.
  const { width: winWidth } = useWindowDimensions();

  // Ref so thumbnails can jump the gallery to the chosen image.
  const galleryRef = useRef<FlatList>(null);

  // Product state
  const [selectedImage, setSelectedImage] = useState(0);
  const [isFavorited,   setIsFavorited]   = useState(false);
  const [descExpanded,  setDescExpanded]  = useState(false);
  const [product,       setProduct]       = useState<Product | null>(null);
  const [similar,       setSimilar]       = useState<Product[]>([]);
  const [loading,       setLoading]       = useState(true);

  // Comments state
  const [comments,     setComments]     = useState<ProductComment[]>([]);
  const [likedIds,     setLikedIds]     = useState<Set<string>>(new Set());
  const [commentText,  setCommentText]  = useState('');
  const [replyTo,      setReplyTo]      = useState<ProductComment | null>(null);
  const [submitting,   setSubmitting]   = useState(false);

  const contentOpacity   = useRef(new Animated.Value(0)).current;
  const commentInputRef  = useRef<TextInput>(null);

  // ── Load product ────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!id) return;
    getProduct(id).then(({ data }) => {
      setProduct(data);
      if (data) getSimilarProducts(id, data.category_id).then(r => setSimilar(r.data));
      setLoading(false);
      Animated.timing(contentOpacity, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    });
  }, [id]);

  // Initialise the heart icon from the user's actual saved products so the
  // state matches the database when the screen opens.
  useEffect(() => {
    if (!user || !id) { setIsFavorited(false); return; }
    getFavorites(user.id).then(({ productIds }) => {
      setIsFavorited(productIds.includes(id));
    });
  }, [user, id]);

  // Realtime: keep the heart in sync if the same user favorites/unfavorites
  // this product from another device or another screen. Filtered by user_id;
  // we re-check whether the current product id is in the favorites set.
  useEffect(() => {
    if (!isSupabaseConfigured || !user || !id) return;
    const channelName = `product-fav-${user.id}-${id}-${Math.random().toString(36).slice(2, 8)}`;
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
          getFavorites(user.id).then(({ productIds }) => {
            setIsFavorited(productIds.includes(id));
          });
        },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, id]);

  // ── Load comments + real-time subscription ──────────────────────────────────

  const loadComments = useCallback(async () => {
    if (!id) return;
    const { data } = await getProductComments(id);
    setComments(data);
    if (user) {
      const liked = await getMyCommentLikes(id, user.id);
      setLikedIds(liked);
    }
  }, [id, user]);

  // Keep the latest loadComments in a ref so the realtime effect below can
  // call it without listing it as a dependency. Listing it triggers a
  // re-subscribe whenever `user` changes, and Supabase Realtime throws
  // "cannot add postgres_changes callbacks ... after subscribe()" because
  // it still has the previous channel registered under the same name.
  const loadCommentsRef = useRef(loadComments);
  useEffect(() => { loadCommentsRef.current = loadComments; }, [loadComments]);

  useEffect(() => {
    loadCommentsRef.current();
    if (!isSupabaseConfigured || !id) return;

    // Unique channel name per mount so a stale registration from a previous
    // effect run can never collide with this one.
    const channelName = `product-comments-${id}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'product_comments',
          filter: `product_id=eq.${id}`,
        },
        () => { loadCommentsRef.current(); },
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [id]);

  // ── Actions ─────────────────────────────────────────────────────────────────

  const shareProduct = () => {
    if (!product) return;
    const currency = CURRENCIES.find(c => c.code === product.currency);
    const symbol   = currency?.symbol ?? product.currency;
    Share.share({
      title: product.name,
      message: `Check out ${product.name} for ${symbol}${product.price} on Dakakeen!`,
    });
  };

  const openWhatsApp = () => {
    if (!product) return;
    openWhatsAppForProduct(
      product,
      product.business?.whatsapp,
      product.business?.shop_name,
    );
  };

  // Start (or resume) the in-app chat with the product's seller. The RPC
  // is idempotent: if a conversation already exists for this (buyer,
  // seller, product) it returns the existing row.
  //
  // The product's joined `business` doesn't expose `owner_id` by design
  // (PRODUCT_SELECT only includes the public fields), so we always fetch
  // it here. One round trip; cached by Supabase's HTTP layer if repeated.
  const messageSeller = async () => {
    if (!product) return;
    if (!user) {
      Alert.alert('Sign in required', 'Please sign in to message the seller.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign In', onPress: () => router.push('/(auth)/login') },
      ]);
      return;
    }
    if (!product.business_id) {
      Alert.alert('Unable to message', 'This product is not linked to a shop.');
      return;
    }

    const { data: biz, error: bizErr } = await supabase
      .from('businesses')
      .select('owner_id, shop_name')
      .eq('id', product.business_id)
      .maybeSingle();
    if (bizErr) {
      console.warn('[product] failed to fetch business owner:', bizErr.message, bizErr);
      Alert.alert('Error', bizErr.message);
      return;
    }
    if (!biz?.owner_id) {
      Alert.alert('Unable to message', "Couldn't find the seller for this product.");
      return;
    }
    if (biz.owner_id === user.id) {
      Alert.alert('That’s you', 'You can’t message your own shop.');
      return;
    }

    const { data: conv, error } = await getOrCreateConversation({
      sellerId:   biz.owner_id,
      productId:  product.id,
      businessId: product.business_id,
    });
    if (error || !conv) {
      const msg = (error as any)?.message ?? 'Could not open the chat. Please try again.';
      console.warn('[product] getOrCreateConversation failed:', error);
      Alert.alert('Error', msg);
      return;
    }
    router.push(`/messages/${conv.id}`);
  };

  // Open driving directions from user's current location to the seller.
  const openDirections = () => {
    if (!product?.business) return;
    openDirectionsToBusiness({
      latitude: undefined,
      longitude: undefined,
      address: undefined,
      city: product.city ?? product.business.city,
      country: product.country ?? product.business.country,
      shop_name: product.business.shop_name,
    });
  };

  const handleLike = async (comment: ProductComment) => {
    if (!user) { Alert.alert('Sign in', 'You need to sign in to like comments.'); return; }
    const liked = likedIds.has(comment.id);
    const delta = liked ? -1 : 1;

    // Optimistic update across top-level and replies
    setLikedIds(prev => {
      const next = new Set(prev);
      liked ? next.delete(comment.id) : next.add(comment.id);
      return next;
    });
    setComments(prev => prev.map(c => {
      if (c.id === comment.id) return { ...c, like_count: c.like_count + delta };
      const replies = c.replies?.map(r =>
        r.id === comment.id ? { ...r, like_count: r.like_count + delta } : r,
      );
      return replies ? { ...c, replies } : c;
    }));

    const { error } = await toggleCommentLike(comment.id, liked);
    if (error) {
      // Revert on failure
      setLikedIds(prev => {
        const next = new Set(prev);
        liked ? next.add(comment.id) : next.delete(comment.id);
        return next;
      });
      setComments(prev => prev.map(c => {
        if (c.id === comment.id) return { ...c, like_count: c.like_count - delta };
        const replies = c.replies?.map(r =>
          r.id === comment.id ? { ...r, like_count: r.like_count - delta } : r,
        );
        return replies ? { ...c, replies } : c;
      }));
    }
  };

  const handleReply = (comment: ProductComment) => {
    setReplyTo(comment);
    setTimeout(() => commentInputRef.current?.focus(), 100);
  };

  const handleDeleteComment = (comment: ProductComment) => {
    Alert.alert('Delete Comment', 'Delete this comment?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          // Optimistic removal
          setComments(prev =>
            prev
              .filter(c => c.id !== comment.id)
              .map(c => ({ ...c, replies: c.replies?.filter(r => r.id !== comment.id) })),
          );
          await deleteProductComment(comment.id);
        },
      },
    ]);
  };

  const submitComment = async () => {
    if (!user)                 { Alert.alert('Sign in', 'Sign in to leave a comment.'); return; }
    if (!commentText.trim())   return;
    if (submitting)            return;

    setSubmitting(true);
    const { error } = await addProductComment(id!, commentText.trim(), replyTo?.id);
    setSubmitting(false);

    if (!error) {
      setCommentText('');
      setReplyTo(null);
    }
  };

  // ── Early returns ────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <>
        <Stack.Screen options={{ title: '' }} />
        <ProductDetailSkeleton />
      </>
    );
  }

  if (!product) {
    return (
      <View style={styles.notFound}>
        <Ionicons name="sad-outline" size={48} color={colors.border} />
        <Text style={styles.notFoundText}>Product not found</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const category    = CATEGORIES.find(c => c.id === product.category_id);
  const currency    = CURRENCIES.find(c => c.code === product.currency);
  const symbol      = currency?.symbol ?? product.currency;
  const isOutOfStock = product.stock_status === 'out_of_stock';

  const totalComments = comments.reduce(
    (acc, c) => acc + 1 + (c.replies?.length ?? 0),
    0,
  );

  // Inline heart handler so we can also bind it to a gallery-overlay button
  // outside the navigation header (the header version was being eaten by the
  // paged FlatList's horizontal swipe gestures on some devices).
  const onHeartPress = () => {
    console.log('[heart] tapped, current isFavorited:', isFavorited, 'user:', user?.id, 'id:', id);
    if (!user) {
      Alert.alert('Sign in', 'Please sign in to save products.');
      return;
    }
    if (!id) return;
    const next = !isFavorited;
    setIsFavorited(next); // optimistic
    toggleFavoriteProduct(user.id, id, next);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: '',
          headerTransparent: true,
          headerRight: () => (
            <View style={styles.headerActions}>
              <TouchableOpacity onPress={shareProduct} style={styles.headerBtn}>
                <Ionicons name="share-outline" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>
          ),
        }}
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
      >
        {/* ── Scrollable content ───────────────────────────────────────────── */}
        <Animated.ScrollView
          style={[styles.root, { opacity: contentOpacity }]}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 180 }}
          keyboardShouldPersistTaps="handled"
        >
          {/* ── Image gallery (paged, swipeable) ────────────────────────────── */}
          <View style={styles.gallery}>
            <FlatList
              ref={galleryRef}
              data={product.images.length ? product.images : ['']}
              keyExtractor={(_, i) => `img-${i}`}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              getItemLayout={(_, index) => ({
                length: winWidth,
                offset: winWidth * index,
                index,
              })}
              onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
                const i = Math.round(e.nativeEvent.contentOffset.x / winWidth);
                setSelectedImage(i);
              }}
              renderItem={({ item }) =>
                item ? (
                  <Image
                    source={{ uri: item }}
                    style={[styles.galleryImg, { width: winWidth }]}
                    resizeMode="contain"
                  />
                ) : (
                  <View style={[styles.galleryImg, styles.galleryEmpty, { width: winWidth }]}>
                    <Text style={{ fontSize: 64 }}>📦</Text>
                  </View>
                )
              }
            />
            {/* Heart button overlaid on the gallery (outside the FlatList so
                the swipe gesture can't intercept the tap). */}
            <TouchableOpacity
              onPress={onHeartPress}
              style={styles.heartFab}
              activeOpacity={0.85}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons
                name={isFavorited ? 'heart' : 'heart-outline'}
                size={22}
                color={isFavorited ? colors.error : colors.text}
              />
            </TouchableOpacity>
            {/* Floating thumbnail strip — tap to jump gallery to that image. */}
            {product.images.length > 1 && (
              <View style={styles.thumbStrip}>
                {product.images.map((img, i) => {
                  const active = i === selectedImage;
                  return (
                    <TouchableOpacity
                      key={i}
                      style={[styles.thumb, active && styles.thumbActive]}
                      onPress={() => {
                        setSelectedImage(i);
                        galleryRef.current?.scrollToIndex({ index: i, animated: true });
                      }}
                      activeOpacity={0.85}
                    >
                      <Image source={{ uri: img }} style={styles.thumbImg} resizeMode="contain" />
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
            {isOutOfStock && (
              <View style={styles.soldOutBanner}>
                <Text style={styles.soldOutTxt}>Out of Stock</Text>
              </View>
            )}
          </View>

          {/* ── Product info card (overlaps the gallery) ───────────────────── */}
          <View style={styles.content}>
            {/* Drag handle */}
            <View style={styles.dragHandle} />

            {/* Title */}
            <Text style={styles.productName}>{product.name}</Text>

            {/* Subtitle — sparkle + category/status */}
            <View style={styles.subtitleRow}>
              <Ionicons name="sparkles" size={13} color={colors.primary} />
              <Text style={styles.subtitleText}>
                {product.stock_status === 'limited' ? 'limited stock'
                  : product.stock_status === 'out_of_stock' ? 'sold out'
                  : category?.name?.toLowerCase() ?? 'available'}
              </Text>
            </View>

            {/* Stats grid: 2 rows × 3 cols. The City cell is tappable —
                tapping it opens driving directions to the shop. */}
            <View style={styles.statsGrid}>
              {[
                { icon: 'pricetag-outline', label: 'Category', value: category ? `${category.icon} ${category.name}` : '—' },
                { icon: 'cube-outline',     label: 'Stock',    value: product.stock_status === 'in_stock' ? 'In Stock' : product.stock_status === 'limited' ? 'Limited' : 'Sold out' },
                { icon: 'location-outline', label: 'City',     value: product.city ?? product.business?.city ?? '—', onPress: openDirections },
                { icon: 'bicycle-outline',  label: 'Delivery', value: product.delivery_available ? 'Available' : 'No' },
                { icon: 'bag-handle-outline', label: 'Pickup', value: product.pickup_available ? 'Available' : 'No' },
                { icon: 'globe-outline',    label: 'Country',  value: product.country ?? product.business?.country ?? '—' },
              ].map((stat, i) => {
                const Cell: any = stat.onPress ? TouchableOpacity : View;
                return (
                  <Cell
                    key={i}
                    style={styles.statCell}
                    onPress={stat.onPress}
                    activeOpacity={stat.onPress ? 0.7 : 1}
                  >
                    <View style={styles.statHead}>
                      <Ionicons name={stat.icon as any} size={13} color={colors.textMuted} />
                      <Text style={styles.statLabel}>{stat.label}</Text>
                      {stat.onPress && (
                        <Ionicons name="navigate-outline" size={11} color={colors.primary} />
                      )}
                    </View>
                    <Text
                      style={[styles.statValue, stat.onPress && styles.statValueLink]}
                      numberOfLines={2}
                    >
                      {stat.value}
                    </Text>
                  </Cell>
                );
              })}
            </View>

            {/* Expandable description */}
            {product.description ? (
              <>
                <View style={styles.expandDivider} />
                <TouchableOpacity
                  style={styles.expandRow}
                  onPress={() => setDescExpanded(v => !v)}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={descExpanded ? 'remove' : 'add'}
                    size={20}
                    color={colors.primary}
                  />
                  <Text style={styles.expandLabel}>Full Description</Text>
                </TouchableOpacity>
                {descExpanded && (
                  <Text style={styles.descriptionText}>{product.description}</Text>
                )}
              </>
            ) : null}

            {/* Tags */}
            {product.tags && product.tags.length > 0 && (
              <View style={styles.tagsRow}>
                {product.tags.map(tag => (
                  <View key={tag} style={styles.tag}>
                    <Text style={styles.tagText}>#{tag}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* Seller card */}
            {product.business && (
              <>
                <View style={styles.divider} />
                <Text style={styles.sectionTitle}>Sold by</Text>
                <TouchableOpacity
                  style={styles.sellerCard}
                  onPress={() => router.push(`/shop/${product.business_id}`)}
                  activeOpacity={0.85}
                >
                  <Image source={{ uri: product.business.logo_url }} style={styles.sellerLogo} />
                  <View style={styles.sellerText}>
                    <Text style={styles.sellerName}>{product.business.shop_name}</Text>
                    <Text style={styles.sellerLocation}>
                      {product.business.city}, {product.business.country}
                    </Text>
                  </View>
                  <View style={styles.sellerArrow}>
                    <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                  </View>
                </TouchableOpacity>
              </>
            )}

            {/* Similar products */}
            {similar.length > 0 && (
              <>
                <View style={styles.divider} />
                <Text style={styles.sectionTitle}>Similar Products</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: spacing.md }}
                >
                  {similar.map((p, i) => (
                    <ProductCard key={p.id} product={p} index={i} />
                  ))}
                </ScrollView>
              </>
            )}

            {/* ── Comments ─────────────────────────────────────────────────── */}
            <View style={styles.divider} />

            <View style={styles.commentsHeader}>
              <Text style={styles.sectionTitle}>
                Comments
              </Text>
              {totalComments > 0 && (
                <View style={styles.commentsBadge}>
                  <Text style={styles.commentsBadgeTxt}>{totalComments}</Text>
                </View>
              )}
            </View>

            {comments.length === 0 ? (
              <View style={styles.noCommentsBox}>
                <Text style={{ fontSize: 28 }}>💬</Text>
                <Text style={styles.noCommentsTxt}>
                  {user ? 'Be the first to comment!' : 'Sign in to leave a comment.'}
                </Text>
              </View>
            ) : (
              <View style={styles.commentsList}>
                {comments.map(comment => (
                  <CommentItem
                    key={comment.id}
                    comment={comment}
                    userId={user?.id}
                    likedIds={likedIds}
                    onLike={handleLike}
                    onReply={handleReply}
                    onDelete={handleDeleteComment}
                  />
                ))}
              </View>
            )}
          </View>
        </Animated.ScrollView>

        {/* ── Fixed bottom area: comment input + action bar ────────────────── */}
        <View style={styles.bottomContainer}>
          {/* Reply-to banner */}
          {replyTo && (
            <View style={styles.replyBanner}>
              <Ionicons name="return-down-forward-outline" size={14} color={colors.primary} />
              <Text style={styles.replyBannerTxt} numberOfLines={1}>
                Replying to <Text style={{ fontWeight: '700' }}>{replyTo.profile?.full_name ?? 'user'}</Text>
              </Text>
              <TouchableOpacity
                onPress={() => setReplyTo(null)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close-circle" size={16} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          )}

          {/* Comment input row */}
          <View style={styles.commentInputRow}>
            <View style={styles.commentAvatarSmall}>
              <Text style={{ fontSize: 14 }}>👤</Text>
            </View>
            <TextInput
              ref={commentInputRef}
              style={styles.commentInput}
              placeholder={user ? (replyTo ? 'Write a reply…' : 'Add a comment…') : 'Sign in to comment'}
              placeholderTextColor={colors.textMuted}
              value={commentText}
              onChangeText={setCommentText}
              multiline
              maxLength={500}
              editable={!!user}
              returnKeyType="send"
              onSubmitEditing={submitComment}
            />
            <TouchableOpacity
              style={[
                styles.sendBtn,
                (!commentText.trim() || submitting) && styles.sendBtnDisabled,
              ]}
              onPress={submitComment}
              disabled={!commentText.trim() || submitting}
            >
              {submitting
                ? <ActivityIndicator size="small" color={colors.white} />
                : <Ionicons name="send" size={15} color={colors.white} />
              }
            </TouchableOpacity>
          </View>

          {/* Divider between input and price/CTA bar */}
          <View style={styles.bottomDivider} />

          {/* Price capsule + Message + Contact CTAs */}
          <View style={styles.actionBar}>
            <View style={styles.priceCapsule}>
              <View style={styles.priceTextBlock}>
                <Text style={styles.priceLabel}>Price</Text>
                <Text style={styles.priceValue}>
                  {symbol}{product.price.toFixed(2)}
                </Text>
              </View>
              {/* Always-available in-app chat. Doesn't depend on the seller
                  having WhatsApp set up, and keeps the conversation in the app. */}
              <TouchableOpacity
                style={[styles.msgBtn, isOutOfStock && styles.btnDisabled]}
                onPress={messageSeller}
                activeOpacity={0.85}
                disabled={isOutOfStock}
              >
                <Ionicons name="chatbubble-ellipses-outline" size={16} color={colors.white} />
                <Text style={styles.ctaBtnText}>Message</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.ctaBtn, isOutOfStock && styles.btnDisabled]}
                onPress={product.business?.whatsapp ? openWhatsApp : shareProduct}
                activeOpacity={0.85}
                disabled={isOutOfStock}
              >
                <Ionicons
                  name={product.business?.whatsapp ? 'logo-whatsapp' : 'share-outline'}
                  size={16}
                  color={colors.white}
                />
                <Text style={styles.ctaBtnText}>
                  {isOutOfStock
                    ? 'Sold Out'
                    : product.business?.whatsapp
                      ? 'WhatsApp'
                      : 'Share'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1, backgroundColor: colors.background },

  notFound: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    gap: spacing.md, backgroundColor: colors.background,
  },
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

  // Gallery — paged, swipeable. Square aspect ratio so the height auto-derives
  // from the live width (rotate / split-screen / any device width).
  gallery: {
    backgroundColor: colors.surface,
    aspectRatio: 1,
    position: 'relative',
  },
  // width is set inline from useWindowDimensions; aspectRatio derives the height.
  galleryImg: {
    aspectRatio: 1,
    backgroundColor: colors.surface,
  },
  galleryEmpty: { alignItems: 'center', justifyContent: 'center' },
  // Heart "save / love" button overlaid on the gallery (top-right).
  // Sits above the FlatList in the View hierarchy so the paged horizontal
  // swipe gesture inside the FlatList can't intercept the tap.
  heartFab: {
    position: 'absolute',
    top: 56, // safe-area + nav-bar offset on most phones
    right: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.md,
    zIndex: 10,
  },

  // Floating thumbnail strip — sits over the bottom of the gallery, tappable.
  thumbStrip: {
    position: 'absolute',
    bottom: 14,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 7,
    paddingHorizontal: 8,
    backgroundColor: 'rgba(0,0,0,0.18)',
    borderRadius: 18,
    ...shadows.md,
  },
  thumb: {
    width: 54,
    height: 64,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  thumbActive: {
    borderColor: colors.white,
    transform: [{ scale: 1.04 }],
  },
  thumbImg: { width: '100%', height: '100%' },
  soldOutBanner: {
    position: 'absolute', bottom: 36, left: 0, right: 0,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingVertical: spacing.sm, alignItems: 'center',
  },
  soldOutTxt: { fontSize: 13, fontWeight: '700', color: colors.white, letterSpacing: 0.5 },

  // Content card — overlaps the gallery with rounded top
  content: {
    backgroundColor: colors.white,
    marginTop: -28,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    gap: spacing.lg,
    ...shadows.lg,
  },
  dragHandle: {
    width: 44, height: 4, borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.xs,
  },
  productName: { fontSize: 22, fontWeight: '800', color: colors.text, lineHeight: 30, letterSpacing: 0.2 },
  subtitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -spacing.sm },
  subtitleText: {
    fontSize: 13,
    fontWeight: '700',
    fontStyle: 'italic',
    color: colors.primary,
  },
  divider: { height: 1, backgroundColor: colors.border },

  // Stats grid (2 rows × 3 cols)
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: spacing.lg,
  },
  statCell: { width: '33.3%', gap: 6, paddingRight: spacing.sm },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statLabel: { fontSize: 11, color: colors.textMuted, fontWeight: '500' },
  statValue: { fontSize: 13, fontWeight: '700', color: colors.text, lineHeight: 18 },
  statValueLink: { color: colors.primary, textDecorationLine: 'underline' },

  // Expandable section
  expandDivider: { height: 1, backgroundColor: colors.borderLight ?? colors.border, marginTop: spacing.xs },
  expandRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  expandLabel: { fontSize: 14, fontWeight: '700', color: colors.text },
  descriptionText: {
    fontSize: 14, color: colors.textSecondary, lineHeight: 22,
    paddingBottom: spacing.sm,
  },

  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text },

  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tag: {
    backgroundColor: colors.surface, paddingHorizontal: spacing.md, paddingVertical: 5,
    borderRadius: borderRadius.full, borderWidth: 1, borderColor: colors.border,
  },
  tagText: { fontSize: 12, color: colors.textSecondary, fontWeight: '500' },

  // Seller
  sellerCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surface, borderRadius: borderRadius.xl,
    padding: spacing.lg, borderWidth: 1, borderColor: colors.border,
  },
  sellerLogo: { width: 48, height: 48, borderRadius: borderRadius.md, backgroundColor: colors.border },
  sellerText: { flex: 1, gap: 2 },
  sellerName: { fontSize: 14, fontWeight: '700', color: colors.text },
  sellerLocation: { fontSize: 12, color: colors.textMuted },
  sellerArrow: {
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center',
  },

  // Comments section
  commentsHeader: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
  },
  commentsBadge: {
    minWidth: 22, height: 22, borderRadius: 11,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 6,
  },
  commentsBadgeTxt: { fontSize: 11, fontWeight: '700', color: colors.white },
  noCommentsBox: {
    alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl,
    backgroundColor: colors.surface, borderRadius: borderRadius.xl,
    borderWidth: 1, borderColor: colors.border,
  },
  noCommentsTxt: { fontSize: 13, color: colors.textMuted },
  commentsList: { gap: spacing.md, paddingBottom: spacing.sm },

  // Comment item
  commentRow: {
    flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start',
  },
  replyWrap: { marginLeft: 36, marginTop: spacing.sm },
  threadLine: {
    width: 2, alignSelf: 'stretch', backgroundColor: colors.border,
    borderRadius: 1, marginRight: -spacing.xs, marginLeft: -spacing.xs,
  },
  commentAvatar: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden', flexShrink: 0,
    borderWidth: 1, borderColor: colors.border,
  },
  commentAvatarImg: { width: '100%', height: '100%' },
  commentBubble: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    gap: 6,
    ...shadows.sm,
  },
  commentMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  commentAuthor: {
    fontSize: 13, fontWeight: '700', color: colors.text, flex: 1,
  },
  commentTime: { fontSize: 11, color: colors.textMuted },
  commentText: { fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
  commentActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: 2 },
  commentAction: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  commentActionTxt: { fontSize: 12, color: colors.textMuted, fontWeight: '500' },

  // Bottom container
  bottomContainer: {
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  replyBanner: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.xl, paddingVertical: 8,
  },
  replyBannerTxt: { flex: 1, fontSize: 12, color: colors.primary },
  commentInputRow: {
    flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm,
    paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm,
  },
  commentAvatarSmall: {
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.border, flexShrink: 0,
  },
  commentInput: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: spacing.md, paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    fontSize: 14, color: colors.text,
    maxHeight: 90,
  },
  sendBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
  },
  sendBtnDisabled: { backgroundColor: colors.border },
  bottomDivider: { height: 1, backgroundColor: colors.border, marginHorizontal: spacing.xl },

  // Bottom action bar — dark capsule (price) + red rounded CTA
  actionBar: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  priceCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A1A1A',
    borderRadius: 999,
    paddingLeft: spacing.xl,
    paddingRight: 6,
    paddingVertical: 6,
    ...shadows.lg,
  },
  priceTextBlock: { flex: 1, gap: 1 },
  priceLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.65)',
    letterSpacing: 0.2,
  },
  priceValue: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.white,
    letterSpacing: 0.3,
  },
  ctaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    minWidth: 110,
  },
  msgBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: '#3B6AFF',
    borderRadius: 999,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    marginRight: 6,
    minWidth: 110,
  },
  ctaBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.white,
    letterSpacing: 0.3,
  },
  btnDisabled: { backgroundColor: colors.textMuted },
});
