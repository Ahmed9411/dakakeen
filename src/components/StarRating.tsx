import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../constants/theme';

interface StarRatingProps {
  rating: number;
  reviewCount?: number;
  size?: number;
  showCount?: boolean;
  compact?: boolean;
}

export function StarRating({ rating, reviewCount, size = 14, showCount = true, compact = false }: StarRatingProps) {
  const fullStars = Math.floor(rating);
  const hasHalf = rating - fullStars >= 0.5;

  return (
    <View style={styles.container}>
      {!compact && (
        <View style={styles.stars}>
          {[1, 2, 3, 4, 5].map(i => (
            <Ionicons
              key={i}
              name={i <= fullStars ? 'star' : i === fullStars + 1 && hasHalf ? 'star-half' : 'star-outline'}
              size={size}
              color={i <= fullStars || (i === fullStars + 1 && hasHalf) ? '#F59E0B' : colors.border}
            />
          ))}
        </View>
      )}
      {compact && (
        <View style={styles.compactBadge}>
          <Ionicons name="star" size={size - 2} color="#F59E0B" />
          <Text style={[styles.ratingText, { fontSize: size }]}>{rating.toFixed(1)}</Text>
        </View>
      )}
      {!compact && <Text style={[styles.ratingText, { fontSize: size }]}>{rating.toFixed(1)}</Text>}
      {showCount && reviewCount !== undefined && (
        <Text style={[styles.countText, { fontSize: size - 1 }]}>({reviewCount})</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  stars: { flexDirection: 'row', gap: 1 },
  compactBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  ratingText: { fontWeight: '600', color: colors.text },
  countText: { color: colors.textMuted },
});
