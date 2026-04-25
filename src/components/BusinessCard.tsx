import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  Animated,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { colors, borderRadius, spacing, shadows } from '../constants/theme';
import { CATEGORIES } from '../constants/categories';
import { StarRating } from './StarRating';
import type { Business } from '../types';

interface BusinessCardProps {
  business: Business;
  style?: ViewStyle;
  variant?: 'horizontal' | 'featured' | 'grid';
  index?: number;
}

export function BusinessCard({ business, style, variant = 'horizontal', index = 0 }: BusinessCardProps) {
  const category = CATEGORIES.find(c => c.id === business.category_id);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(10)).current;
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 320, delay: index * 55, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, delay: index * 55, useNativeDriver: true, tension: 70, friction: 9 }),
    ]).start();
  }, [opacity, translateY, index]);

  const pressIn = () => Animated.spring(scale, { toValue: 0.97, useNativeDriver: true, tension: 100, friction: 6 }).start();
  const pressOut = () => Animated.spring(scale, { toValue: 1, useNativeDriver: true, tension: 100, friction: 6 }).start();
  const onPress = () => router.push(`/shop/${business.id}`);
  const anim = { opacity, transform: [{ translateY }, { scale }] };

  // ── Grid variant — vertical 2-column card with cover + logo overlay ──────
  if (variant === 'grid') {
    return (
      <Animated.View style={[styles.gridCard, style, anim]}>
        <TouchableOpacity onPress={onPress} onPressIn={pressIn} onPressOut={pressOut} activeOpacity={1}>
          {/* Cover image fills the top half of the card */}
          <View style={styles.gridCoverWrap}>
            <Image
              source={{ uri: business.cover_url ?? business.logo_url }}
              style={styles.gridCover}
              resizeMode="cover"
            />
            {/* Logo as a small avatar overlay (bottom-left) */}
            {business.logo_url && (
              <View style={styles.gridLogoWrap}>
                <Image source={{ uri: business.logo_url }} style={styles.gridLogo} />
              </View>
            )}
            {/* Verified ribbon (top-right) */}
            {business.is_verified && (
              <View style={styles.gridVerified}>
                <Ionicons name="checkmark-circle" size={14} color={colors.white} />
              </View>
            )}
          </View>
          {/* Body — name + city + delivery pill */}
          <View style={styles.gridBody}>
            <Text style={styles.gridName} numberOfLines={1}>{business.shop_name}</Text>
            <View style={styles.gridLocRow}>
              <Ionicons name="location-outline" size={10} color={colors.textMuted} />
              <Text style={styles.gridLoc} numberOfLines={1}>
                {business.city}, {business.country_code}
              </Text>
            </View>
            {category && (
              <Text style={styles.gridCat} numberOfLines={1}>
                {category.icon} {category.name}
              </Text>
            )}
          </View>
        </TouchableOpacity>
      </Animated.View>
    );
  }

  // ── Featured variant — tall card with image bg ───────────────────────────
  if (variant === 'featured') {
    return (
      <Animated.View style={[styles.featured, style, anim]}>
        <TouchableOpacity onPress={onPress} onPressIn={pressIn} onPressOut={pressOut} activeOpacity={1} style={StyleSheet.absoluteFill}>
          <Image source={{ uri: business.cover_url ?? business.logo_url }} style={styles.featuredImg} />
          <View style={styles.featuredOverlay} />
          {/* Status chips */}
          <View style={styles.featuredBadges}>
            {business.is_featured && (
              <View style={styles.chip}>
                <Text style={styles.chipTxt}>⭐ Featured</Text>
              </View>
            )}
            {business.is_verified && (
              <View style={[styles.chip, styles.chipGreen]}>
                <Ionicons name="checkmark-circle" size={11} color={colors.white} />
                <Text style={[styles.chipTxt, { color: colors.white }]}>Verified</Text>
              </View>
            )}
          </View>
          {/* Bottom info */}
          <View style={styles.featuredFooter}>
            <View style={styles.featuredLogoWrap}>
              {business.logo_url
                ? <Image source={{ uri: business.logo_url }} style={styles.featuredLogo} />
                : <Text style={{ fontSize: 18 }}>{category?.icon ?? '🏪'}</Text>
              }
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.featuredName} numberOfLines={1}>{business.shop_name}</Text>
              <Text style={styles.featuredLocation}>
                📍 {business.city}, {business.country_code}
              </Text>
              <StarRating rating={business.rating} reviewCount={business.review_count} size={11} />
            </View>
          </View>
          {business.delivery_available && (
            <View style={styles.deliveryPill}>
              <Ionicons name="bicycle-outline" size={10} color={colors.primary} />
              <Text style={styles.deliveryPillTxt}>Delivery</Text>
            </View>
          )}
        </TouchableOpacity>
      </Animated.View>
    );
  }

  // ── Horizontal (default) ─────────────────────────────────────────────────
  return (
    <Animated.View style={[styles.card, style, anim]}>
      <TouchableOpacity onPress={onPress} onPressIn={pressIn} onPressOut={pressOut} activeOpacity={1} style={styles.cardInner}>
        <Image source={{ uri: business.logo_url ?? business.cover_url }} style={styles.logo} />
        <View style={styles.cardBody}>
          {/* Name row */}
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>{business.shop_name}</Text>
            {business.is_verified && (
              <Ionicons name="checkmark-circle" size={14} color={colors.primary} />
            )}
          </View>
          {/* Category */}
          <Text style={styles.cat} numberOfLines={1}>
            {category?.icon} {category?.name}
          </Text>
          {/* Location */}
          <View style={styles.locRow}>
            <Ionicons name="location-outline" size={11} color={colors.textMuted} />
            <Text style={styles.loc} numberOfLines={1}>{business.city}, {business.country}</Text>
          </View>
          {/* Footer */}
          <View style={styles.cardFooter}>
            <StarRating rating={business.rating} reviewCount={business.review_count} size={11} compact />
            {business.delivery_available && (
              <View style={styles.deliveryTag}>
                <Ionicons name="bicycle-outline" size={10} color={colors.primary} />
                <Text style={styles.deliveryTxt}>Delivery</Text>
              </View>
            )}
          </View>
        </View>
        <Ionicons name="chevron-forward" size={15} color={colors.border} />
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // ── Horizontal card
  card: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  cardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    gap: spacing.md,
  },
  logo: {
    width: 60, height: 60, borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
  },
  cardBody: { flex: 1, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  name: { fontSize: 14, fontWeight: '700', color: colors.text, flex: 1 },
  cat: { fontSize: 12, color: colors.textSecondary },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  loc: { fontSize: 11, color: colors.textMuted, flex: 1 },
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  deliveryTag: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: colors.primaryLight, paddingHorizontal: 6, paddingVertical: 2,
    borderRadius: borderRadius.full,
  },
  deliveryTxt: { fontSize: 10, fontWeight: '600', color: colors.primary },

  // ── Grid card (2-column, cover-first)
  gridCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.xl,
    borderWidth: 1, borderColor: colors.border,
    overflow: 'hidden',
    ...shadows.sm,
  },
  gridCoverWrap: {
    aspectRatio: 16 / 10,
    position: 'relative',
    backgroundColor: colors.surface,
  },
  gridCover: { width: '100%', height: '100%' },
  gridLogoWrap: {
    position: 'absolute',
    bottom: 8, left: 8,
    width: 32, height: 32, borderRadius: 16,
    borderWidth: 2, borderColor: colors.white,
    backgroundColor: colors.white,
    overflow: 'hidden',
    ...shadows.sm,
  },
  gridLogo: { width: '100%', height: '100%' },
  gridVerified: {
    position: 'absolute', top: 8, right: 8,
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
    ...shadows.sm,
  },
  gridBody: { padding: 10, gap: 3 },
  gridName: { fontSize: 13, fontWeight: '700', color: colors.text },
  gridLocRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  gridLoc: { fontSize: 11, color: colors.textMuted, flex: 1 },
  gridCat: { fontSize: 10, color: colors.textSecondary, marginTop: 2 },

  // ── Featured card
  featured: {
    width: 210, height: 165,
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    ...shadows.md,
  },
  featuredImg: { ...StyleSheet.absoluteFillObject },
  featuredOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.42)' },
  featuredBadges: {
    position: 'absolute', top: spacing.md, left: spacing.md,
    flexDirection: 'row', gap: 5,
  },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: 'rgba(255,255,255,0.9)',
    paddingHorizontal: 7, paddingVertical: 3,
    borderRadius: borderRadius.full,
  },
  chipGreen: { backgroundColor: colors.primary },
  chipTxt: { fontSize: 10, fontWeight: '700', color: colors.text },
  featuredFooter: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    padding: spacing.md,
  },
  featuredLogoWrap: {
    width: 34, height: 34, borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  featuredLogo: { width: 34, height: 34 },
  featuredName: { fontSize: 13, fontWeight: '700', color: colors.white },
  featuredLocation: { fontSize: 10, color: 'rgba(255,255,255,0.8)' },
  deliveryPill: {
    position: 'absolute', top: spacing.md, right: spacing.md,
    flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: 'rgba(255,255,255,0.92)',
    paddingHorizontal: 7, paddingVertical: 3, borderRadius: borderRadius.full,
  },
  deliveryPillTxt: { fontSize: 10, fontWeight: '700', color: colors.primary },
});
