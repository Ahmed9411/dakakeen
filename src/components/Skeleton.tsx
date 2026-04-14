import React, { useEffect, useRef } from 'react';
import { Animated, View, StyleSheet, type ViewStyle } from 'react-native';
import { colors, borderRadius, spacing } from '../constants/theme';

interface SkeletonProps {
  width?: number | `${number}%`;
  height: number;
  borderRadius?: number;
  style?: ViewStyle;
}

export function Skeleton({ width = '100%', height, borderRadius: br = 8, style }: SkeletonProps) {
  const opacity = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.4, duration: 700, useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        {
          width: width as ViewStyle['width'],
          height,
          borderRadius: br,
          backgroundColor: '#EBEBEB',
          opacity,
        },
        style,
      ]}
    />
  );
}

// ── Pre-built skeleton layouts ──────────────────────────────────────────────

export function BusinessCardSkeleton() {
  return (
    <View style={sk.card}>
      <Skeleton width={64} height={64} borderRadius={borderRadius.md} />
      <View style={sk.content}>
        <Skeleton height={14} width="70%" borderRadius={6} />
        <Skeleton height={11} width="45%" borderRadius={5} style={{ marginTop: 6 }} />
        <Skeleton height={11} width="55%" borderRadius={5} style={{ marginTop: 4 }} />
        <View style={sk.row}>
          <Skeleton height={11} width="35%" borderRadius={5} />
          <Skeleton height={20} width={60} borderRadius={10} />
        </View>
      </View>
    </View>
  );
}

export function FeaturedCardSkeleton() {
  return (
    <Skeleton
      width={220}
      height={160}
      borderRadius={borderRadius.xl}
      style={{ marginRight: spacing.md }}
    />
  );
}

export function ProductCardSkeleton() {
  return (
    <View style={sk.productCard}>
      <Skeleton width="100%" height={150} borderRadius={0} />
      <View style={sk.productContent}>
        <Skeleton height={13} width="85%" borderRadius={5} />
        <Skeleton height={13} width="55%" borderRadius={5} style={{ marginTop: 6 }} />
        <Skeleton height={11} width="65%" borderRadius={5} style={{ marginTop: 4 }} />
      </View>
    </View>
  );
}

export function HomeSkeleton() {
  return (
    <View style={sk.homeContainer}>
      <View style={sk.section}>
        <Skeleton height={18} width={140} borderRadius={6} style={{ marginBottom: spacing.lg }} />
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <FeaturedCardSkeleton />
          <FeaturedCardSkeleton />
        </View>
      </View>
      <View style={sk.section}>
        <Skeleton height={18} width={160} borderRadius={6} style={{ marginBottom: spacing.lg }} />
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <ProductCardSkeleton />
          <ProductCardSkeleton />
        </View>
      </View>
      <View style={sk.section}>
        <Skeleton height={18} width={150} borderRadius={6} style={{ marginBottom: spacing.lg }} />
        <BusinessCardSkeleton />
        <View style={{ height: spacing.md }} />
        <BusinessCardSkeleton />
        <View style={{ height: spacing.md }} />
        <BusinessCardSkeleton />
      </View>
    </View>
  );
}

const sk = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    gap: spacing.md,
  },
  content: { flex: 1, gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  productCard: {
    width: 170,
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
  },
  productContent: { padding: spacing.md, gap: 6 },
  homeContainer: { padding: spacing.xl },
  section: { paddingTop: spacing.xxl },
});
