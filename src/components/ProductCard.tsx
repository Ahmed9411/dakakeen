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
import { CURRENCIES } from '../constants/categories';
import type { Product } from '../types';

interface ProductCardProps {
  product: Product;
  style?: ViewStyle;
  onFavorite?: () => void;
  isFavorited?: boolean;
  index?: number;
}

export function ProductCard({ product, style, onFavorite, isFavorited, index = 0 }: ProductCardProps) {
  const currency = CURRENCIES.find(c => c.code === product.currency);
  const symbol = currency?.symbol ?? product.currency;

  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(12)).current;
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 320, delay: index * 55, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, delay: index * 55, useNativeDriver: true, tension: 70, friction: 9 }),
    ]).start();
  }, [opacity, translateY, index]);

  const handlePressIn = () =>
    Animated.spring(scale, { toValue: 0.97, useNativeDriver: true, tension: 100, friction: 6 }).start();
  const handlePressOut = () =>
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, tension: 100, friction: 6 }).start();

  const isOutOfStock = product.stock_status === 'out_of_stock';

  return (
    <Animated.View style={[styles.card, style, { opacity, transform: [{ translateY }, { scale }] }]}>
      <TouchableOpacity
        onPress={() => router.push(`/product/${product.id}`)}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        activeOpacity={1}
        style={styles.inner}
      >
        {/* Image */}
        <View style={styles.imgWrapper}>
          <Image
            source={{ uri: product.images[0] }}
            style={styles.img}
            resizeMode="cover"
          />
          {/* Favorite */}
          <TouchableOpacity
            style={styles.heartBtn}
            onPress={onFavorite}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons
              name={isFavorited ? 'heart' : 'heart-outline'}
              size={18}
              color={isFavorited ? colors.error : colors.textMuted}
            />
          </TouchableOpacity>
          {/* Delivery badge */}
          {product.delivery_available && (
            <View style={styles.deliveryBadge}>
              <Ionicons name="bicycle-outline" size={10} color={colors.primary} />
            </View>
          )}
          {/* Sold out overlay */}
          {isOutOfStock && (
            <View style={styles.soldOut}>
              <Text style={styles.soldOutTxt}>Sold Out</Text>
            </View>
          )}
        </View>

        {/* Info */}
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={2}>{product.name}</Text>
          <Text style={styles.price}>{symbol}{product.price.toFixed(2)}</Text>
          {product.business && (
            <Text style={styles.shopName} numberOfLines={1}>{product.business.shop_name}</Text>
          )}
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 160,
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  inner: { flex: 1 },
  imgWrapper: { height: 160, position: 'relative', backgroundColor: colors.surface },
  img: { width: '100%', height: '100%' },
  heartBtn: {
    position: 'absolute', top: spacing.sm, right: spacing.sm,
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center',
    ...shadows.sm,
  },
  deliveryBadge: {
    position: 'absolute', bottom: spacing.sm, left: spacing.sm,
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center',
  },
  soldOut: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center',
  },
  soldOutTxt: { color: colors.white, fontSize: 12, fontWeight: '700' },
  info: { padding: spacing.md, gap: 3 },
  name: { fontSize: 13, fontWeight: '500', color: colors.textSecondary, lineHeight: 18 },
  price: { fontSize: 15, fontWeight: '700', color: colors.text },
  shopName: { fontSize: 11, color: colors.textMuted },
});
