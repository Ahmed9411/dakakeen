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
  Dimensions,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, router, Stack } from 'expo-router';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { CATEGORIES, CURRENCIES } from '../../src/constants/categories';
import { ProductCard } from '../../src/components/ProductCard';
import { Badge } from '../../src/components/ui/Badge';
import { Skeleton } from '../../src/components/Skeleton';
import { getProduct, getSimilarProducts } from '../../src/services/api';
import type { Product } from '../../src/types';

const { width: W } = Dimensions.get('window');

function ProductDetailSkeleton() {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} showsVerticalScrollIndicator={false}>
      <Skeleton width={W} height={340} borderRadius={0} />
      <View style={{ padding: spacing.xl, gap: spacing.lg }}>
        <Skeleton height={13} width="35%" borderRadius={6} />
        <Skeleton height={22} width="80%" borderRadius={6} />
        <Skeleton height={30} width="40%" borderRadius={6} />
        <View style={{ height: 1, backgroundColor: colors.border }} />
        <Skeleton height={14} width="100%" borderRadius={5} />
        <Skeleton height={14} width="90%" borderRadius={5} />
        <Skeleton height={14} width="70%" borderRadius={5} />
      </View>
    </ScrollView>
  );
}

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [selectedImage, setSelectedImage] = useState(0);
  const [isFavorited, setIsFavorited] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [product, setProduct] = useState<Product | null>(null);
  const [similar, setSimilar] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const contentOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!id) return;
    getProduct(id).then(({ data }) => {
      setProduct(data);
      if (data) getSimilarProducts(id, data.category_id).then(r => setSimilar(r.data));
      setLoading(false);
      Animated.timing(contentOpacity, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    });
  }, [id]);

  const shareProduct = () => {
    if (!product) return;
    const currency = CURRENCIES.find(c => c.code === product.currency);
    const symbol = currency?.symbol ?? product.currency;
    Share.share({
      title: product.name,
      message: `Check out ${product.name} for ${symbol}${product.price} on Dakakeen!`,
    });
  };

  const openWhatsApp = () => {
    if (!product?.business?.whatsapp) return;
    const currency = CURRENCIES.find(c => c.code === product.currency);
    const symbol = currency?.symbol ?? product.currency;
    const num = product.business.whatsapp.replace(/\D/g, '');
    const msg = encodeURIComponent(
      `Hi! I'm interested in your product: *${product.name}* (${symbol}${product.price}) on Dakakeen.`
    );
    Linking.openURL(`https://wa.me/${num}?text=${msg}`);
  };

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

  const category = CATEGORIES.find(c => c.id === product.category_id);
  const currency = CURRENCIES.find(c => c.code === product.currency);
  const symbol = currency?.symbol ?? product.currency;
  const isOutOfStock = product.stock_status === 'out_of_stock';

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
              <TouchableOpacity onPress={shareProduct} style={styles.headerBtn}>
                <Ionicons name="share-outline" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>
          ),
        }}
      />

      <Animated.ScrollView
        style={[styles.root, { opacity: contentOpacity }]}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 100 }}
      >
        {/* ── Image gallery ──────────────────────────────────────────────── */}
        <View style={styles.gallery}>
          <Image
            source={{ uri: product.images[selectedImage] }}
            style={styles.mainImage}
            resizeMode="contain"
          />
          {isOutOfStock && (
            <View style={styles.soldOutBanner}>
              <Text style={styles.soldOutTxt}>Out of Stock</Text>
            </View>
          )}
        </View>

        {/* Thumbnail row */}
        {product.images.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.thumbnails}
          >
            {product.images.map((img, i) => (
              <TouchableOpacity
                key={i}
                onPress={() => setSelectedImage(i)}
                style={[styles.thumbnail, i === selectedImage && styles.thumbnailActive]}
              >
                <Image source={{ uri: img }} style={styles.thumbnailImg} resizeMode="contain" />
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* ── Product info ───────────────────────────────────────────────── */}
        <View style={styles.content}>
          {/* Category + badges row */}
          <View style={styles.metaRow}>
            {category && (
              <Text style={styles.categoryLabel}>{category.icon} {category.name}</Text>
            )}
            {product.stock_status === 'limited' && (
              <Badge label="Limited Stock" variant="warning" />
            )}
          </View>

          {/* Name */}
          <Text style={styles.productName}>{product.name}</Text>

          {/* Price */}
          <Text style={styles.price}>{symbol}{product.price.toFixed(2)}</Text>

          {/* Divider */}
          <View style={styles.divider} />

          {/* Delivery / Pickup */}
          <View style={styles.optionsRow}>
            {product.delivery_available && (
              <View style={styles.optionChip}>
                <Ionicons name="bicycle-outline" size={14} color={colors.primary} />
                <Text style={styles.optionChipTxt}>Delivery</Text>
              </View>
            )}
            {product.pickup_available && (
              <View style={styles.optionChip}>
                <Ionicons name="bag-handle-outline" size={14} color={colors.primary} />
                <Text style={styles.optionChipTxt}>Pickup</Text>
              </View>
            )}
            <View style={styles.optionChip}>
              <Ionicons name="location-outline" size={14} color={colors.textMuted} />
              <Text style={[styles.optionChipTxt, { color: colors.textMuted }]}>
                {product.city ?? product.business?.city}
              </Text>
            </View>
          </View>

          {/* Divider */}
          <View style={styles.divider} />

          {/* Description */}
          {product.description && (
            <View style={styles.descSection}>
              <Text style={styles.sectionTitle}>Description</Text>
              <Text
                style={styles.description}
                numberOfLines={descExpanded ? undefined : 4}
              >
                {product.description}
              </Text>
              {product.description.length > 160 && (
                <TouchableOpacity onPress={() => setDescExpanded(v => !v)}>
                  <Text style={styles.readMore}>{descExpanded ? 'Show less' : 'Read more'}</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Tags */}
          {product.tags && product.tags.length > 0 && (
            <View style={styles.tagsSection}>
              <View style={styles.tagsRow}>
                {product.tags.map(tag => (
                  <View key={tag} style={styles.tag}>
                    <Text style={styles.tagText}>#{tag}</Text>
                  </View>
                ))}
              </View>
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
                <Image
                  source={{ uri: product.business.logo_url }}
                  style={styles.sellerLogo}
                />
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
        </View>
      </Animated.ScrollView>

      {/* ── Fixed bottom action bar ────────────────────────────────────── */}
      <View style={styles.bottomBar}>
        {product.business?.whatsapp ? (
          <>
            <TouchableOpacity
              style={styles.buyNowBtn}
              onPress={shareProduct}
              activeOpacity={0.85}
            >
              <Text style={styles.buyNowTxt}>Share</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.addToCartBtn, isOutOfStock && styles.btnDisabled]}
              onPress={openWhatsApp}
              activeOpacity={0.85}
              disabled={isOutOfStock}
            >
              <Ionicons name="logo-whatsapp" size={18} color={colors.white} />
              <Text style={styles.addToCartTxt}>
                {isOutOfStock ? 'Out of Stock' : 'Order via WhatsApp'}
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <TouchableOpacity
              style={styles.buyNowBtn}
              onPress={shareProduct}
              activeOpacity={0.85}
            >
              <Text style={styles.buyNowTxt}>Share</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.addToCartBtn, isOutOfStock && styles.btnDisabled]}
              activeOpacity={0.85}
              disabled={isOutOfStock}
            >
              <Ionicons name="bag-outline" size={18} color={colors.white} />
              <Text style={styles.addToCartTxt}>
                {isOutOfStock ? 'Out of Stock' : 'Enquire'}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>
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

  // Gallery
  gallery: {
    backgroundColor: colors.surface,
    position: 'relative',
  },
  mainImage: { width: W, height: 320, backgroundColor: colors.surface },
  soldOutBanner: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  soldOutTxt: { fontSize: 13, fontWeight: '700', color: colors.white, letterSpacing: 0.5 },

  thumbnails: { paddingHorizontal: spacing.xl, paddingVertical: spacing.md, gap: spacing.sm },
  thumbnail: {
    width: 64, height: 64, borderRadius: borderRadius.md, overflow: 'hidden',
    borderWidth: 2, borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  thumbnailActive: { borderColor: colors.primary },
  thumbnailImg: { width: '100%', height: '100%' },

  // Content
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, gap: spacing.lg },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  categoryLabel: { fontSize: 13, color: colors.textMuted, fontWeight: '500' },
  productName: { fontSize: 22, fontWeight: '700', color: colors.text, lineHeight: 30 },
  price: { fontSize: 28, fontWeight: '800', color: colors.primary },
  divider: { height: 1, backgroundColor: colors.border },

  optionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  optionChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.md, paddingVertical: 6,
    borderRadius: borderRadius.full,
  },
  optionChipTxt: { fontSize: 12, fontWeight: '600', color: colors.primary },

  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  descSection: { gap: spacing.sm },
  description: { fontSize: 14, color: colors.textSecondary, lineHeight: 22 },
  readMore: { fontSize: 13, fontWeight: '700', color: colors.primary, marginTop: 4 },

  tagsSection: {},
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tag: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md, paddingVertical: 5,
    borderRadius: borderRadius.full,
    borderWidth: 1, borderColor: colors.border,
  },
  tagText: { fontSize: 12, color: colors.textSecondary, fontWeight: '500' },

  // Seller
  sellerCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    borderWidth: 1, borderColor: colors.border,
  },
  sellerLogo: { width: 48, height: 48, borderRadius: borderRadius.md, backgroundColor: colors.border },
  sellerText: { flex: 1, gap: 2 },
  sellerName: { fontSize: 14, fontWeight: '700', color: colors.text },
  sellerLocation: { fontSize: 12, color: colors.textMuted },
  sellerArrow: {
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: colors.background,
    alignItems: 'center', justifyContent: 'center',
  },

  // Bottom bar
  bottomBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderTopWidth: 1, borderTopColor: colors.border,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  buyNowBtn: {
    flex: 1,
    alignItems: 'center', justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: borderRadius.lg,
    borderWidth: 1.5, borderColor: colors.primary,
  },
  buyNowTxt: { fontSize: 15, fontWeight: '700', color: colors.primary },
  addToCartBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: 14,
    borderRadius: borderRadius.lg,
    backgroundColor: colors.primary,
  },
  addToCartTxt: { fontSize: 15, fontWeight: '700', color: colors.white },
  btnDisabled: { backgroundColor: colors.textMuted, borderColor: colors.textMuted },
});
