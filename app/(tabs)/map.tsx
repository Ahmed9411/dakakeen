import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { CATEGORIES } from '../../src/constants/categories';
import { getBusinesses } from '../../src/services/api';
import { StarRating } from '../../src/components/StarRating';
import type { Business } from '../../src/types';

// Conditional map import for platforms that support it
let MapView: any = null;
let Marker: any = null;
let Callout: any = null;
try {
  const Maps = require('react-native-maps');
  MapView = Maps.default;
  Marker = Maps.Marker;
  Callout = Maps.Callout;
} catch {}

const HAS_MAPS = MapView !== null && Platform.OS !== 'web';

export default function MapScreen() {
  const [selectedBusiness, setSelectedBusiness] = useState<Business | null>(null);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const mapRef = useRef<any>(null);

  const goToMyLocation = useCallback(async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return;
    const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    mapRef.current?.animateToRegion({
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      latitudeDelta: 0.05,
      longitudeDelta: 0.05,
    }, 500);
  }, []);

  const [allBusinesses, setAllBusinesses] = useState<Business[]>([]);
  useEffect(() => {
    getBusinesses().then(({ data }) => {
      setAllBusinesses(data.filter(b => b.latitude && b.longitude));
    });
  }, []);

  const filtered = activeCategory
    ? allBusinesses.filter(b => b.category_id === activeCategory)
    : allBusinesses;

  const handleMarkerPress = (biz: Business) => {
    setSelectedBusiness(biz);
    if (mapRef.current && biz.latitude && biz.longitude) {
      mapRef.current.animateToRegion({
        latitude: biz.latitude - 0.02,
        longitude: biz.longitude,
        latitudeDelta: 0.1,
        longitudeDelta: 0.1,
      }, 500);
    }
  };

  const getCategoryIcon = (categoryId: string) => {
    return CATEGORIES.find(c => c.id === categoryId)?.icon ?? '🏪';
  };
  const getCategoryColor = (categoryId: string) => {
    return CATEGORIES.find(c => c.id === categoryId)?.color ?? colors.primary;
  };

  if (!HAS_MAPS) {
    return <MapFallback businesses={filtered} selectedBusiness={selectedBusiness} onSelect={setSelectedBusiness} />;
  }

  return (
    <View style={styles.root}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFillObject}
        initialRegion={{
          latitude: 51.5074,
          longitude: -0.1278,
          latitudeDelta: 15,
          longitudeDelta: 15,
        }}
        showsUserLocation
        showsMyLocationButton={false}
        mapType="standard"
      >
        {filtered.map(biz => (
          <Marker
            key={biz.id}
            coordinate={{ latitude: biz.latitude!, longitude: biz.longitude! }}
            onPress={() => handleMarkerPress(biz)}
          >
            <View style={[styles.markerContainer, { borderColor: getCategoryColor(biz.category_id) }]}>
              <Text style={styles.markerEmoji}>{getCategoryIcon(biz.category_id)}</Text>
            </View>
          </Marker>
        ))}
      </MapView>

      {/* Top overlays */}
      <SafeAreaView edges={['top']} pointerEvents="box-none">
        <View style={styles.topOverlay}>
          <Text style={styles.mapTitle}>Map View</Text>
          <TouchableOpacity style={styles.myLocationBtn} onPress={goToMyLocation}>
            <Ionicons name="locate" size={22} color={colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Category filter chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryChips}
          pointerEvents="box-none"
        >
          <TouchableOpacity
            style={[styles.categoryChip, !activeCategory && styles.categoryChipActive]}
            onPress={() => setActiveCategory(null)}
          >
            <Text style={[styles.categoryChipText, !activeCategory && styles.categoryChipTextActive]}>All</Text>
          </TouchableOpacity>
          {CATEGORIES.slice(0, 8).map(cat => (
            <TouchableOpacity
              key={cat.id}
              style={[styles.categoryChip, activeCategory === cat.id && styles.categoryChipActive]}
              onPress={() => setActiveCategory(prev => prev === cat.id ? null : cat.id)}
            >
              <Text style={styles.categoryChipEmoji}>{cat.icon}</Text>
              <Text style={[styles.categoryChipText, activeCategory === cat.id && styles.categoryChipTextActive]}>
                {cat.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </SafeAreaView>

      {/* Business count */}
      <View style={styles.countBadge}>
        <Text style={styles.countText}>{filtered.length} businesses</Text>
      </View>

      {/* Selected business preview */}
      {selectedBusiness && (
        <BusinessPreview
          business={selectedBusiness}
          onClose={() => setSelectedBusiness(null)}
          onOpen={() => router.push(`/shop/${selectedBusiness.id}`)}
        />
      )}
    </View>
  );
}

function BusinessPreview({
  business,
  onClose,
  onOpen,
}: {
  business: Business;
  onClose: () => void;
  onOpen: () => void;
}) {
  const category = CATEGORIES.find(c => c.id === business.category_id);
  return (
    <View style={previewStyles.container}>
      <TouchableOpacity style={previewStyles.card} onPress={onOpen} activeOpacity={0.9}>
        <Image
          source={{ uri: business.logo_url ?? business.cover_url }}
          style={previewStyles.image}
        />
        <View style={previewStyles.content}>
          <View style={previewStyles.header}>
            <Text style={previewStyles.name} numberOfLines={1}>{business.shop_name}</Text>
            {business.is_verified && <Ionicons name="checkmark-circle" size={14} color={colors.verified} />}
          </View>
          <Text style={previewStyles.category}>{category?.icon} {category?.name}</Text>
          <View style={previewStyles.meta}>
            <Ionicons name="location-outline" size={12} color={colors.textMuted} />
            <Text style={previewStyles.location}>{business.city}</Text>
            {business.delivery_available && (
              <View style={previewStyles.deliveryBadge}>
                <Text style={previewStyles.deliveryText}>Delivery</Text>
              </View>
            )}
          </View>
          <StarRating rating={business.rating} reviewCount={business.review_count} size={12} compact />
        </View>
        <TouchableOpacity onPress={onClose} style={previewStyles.closeBtn}>
          <Ionicons name="close" size={18} color={colors.textSecondary} />
        </TouchableOpacity>
      </TouchableOpacity>
    </View>
  );
}

// Fallback list view when maps aren't available (web / simulator)
function MapFallback({
  businesses,
  selectedBusiness,
  onSelect,
}: {
  businesses: Business[];
  selectedBusiness: Business | null;
  onSelect: (b: Business) => void;
}) {
  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.fallbackHeader}>
        <Text style={styles.mapTitle}>Business Locations</Text>
        <Text style={styles.fallbackSubtitle}>Interactive map coming soon on device</Text>
      </View>
      <ScrollView contentContainerStyle={styles.fallbackList} showsVerticalScrollIndicator={false}>
        {businesses.map(biz => {
          const cat = CATEGORIES.find(c => c.id === biz.category_id);
          return (
            <TouchableOpacity
              key={biz.id}
              style={[styles.fallbackCard, selectedBusiness?.id === biz.id && styles.fallbackCardActive]}
              onPress={() => router.push(`/shop/${biz.id}`)}
              activeOpacity={0.85}
            >
              <View style={[styles.fallbackEmoji, { backgroundColor: `${cat?.color ?? colors.primary}15` }]}>
                <Text style={{ fontSize: 22 }}>{cat?.icon ?? '🏪'}</Text>
              </View>
              <View style={styles.fallbackContent}>
                <Text style={styles.fallbackName} numberOfLines={1}>{biz.shop_name}</Text>
                <View style={styles.fallbackMeta}>
                  <Ionicons name="location-outline" size={12} color={colors.textMuted} />
                  <Text style={styles.fallbackLocation}>{biz.city}, {biz.country}</Text>
                </View>
                <StarRating rating={biz.rating} reviewCount={biz.review_count} size={11} compact />
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  topOverlay: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: spacing.xl,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  mapTitle: { ...typography.h2, color: colors.text },
  myLocationBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.md,
  },
  categoryChips: { paddingHorizontal: spacing.xl, gap: spacing.sm, paddingBottom: spacing.sm },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: borderRadius.full,
    backgroundColor: colors.surfaceElevated,
    ...shadows.sm,
  },
  categoryChipActive: { backgroundColor: colors.primary },
  categoryChipEmoji: { fontSize: 12 },
  categoryChipText: { fontSize: 12, fontWeight: '600', color: colors.text },
  categoryChipTextActive: { color: colors.white },
  markerContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    ...shadows.md,
  },
  markerEmoji: { fontSize: 18 },
  countBadge: {
    position: 'absolute',
    bottom: 180,
    alignSelf: 'center',
    backgroundColor: colors.text,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    opacity: 0.8,
  },
  countText: { fontSize: 12, fontWeight: '600', color: colors.white },
  // Fallback
  fallbackHeader: { paddingHorizontal: spacing.xl, paddingVertical: spacing.xl, gap: 4 },
  fallbackSubtitle: { fontSize: 13, color: colors.textMuted },
  fallbackList: { paddingHorizontal: spacing.xl, gap: spacing.md, paddingBottom: 100 },
  fallbackCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    ...shadows.sm,
  },
  fallbackCardActive: { borderWidth: 1.5, borderColor: colors.primary },
  fallbackEmoji: {
    width: 52,
    height: 52,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackContent: { flex: 1, gap: 4 },
  fallbackName: { ...typography.h4, color: colors.text },
  fallbackMeta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  fallbackLocation: { ...typography.caption, color: colors.textMuted },
});

const previewStyles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 100,
    left: spacing.xl,
    right: spacing.xl,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.xl,
    padding: spacing.md,
    ...shadows.lg,
  },
  image: { width: 60, height: 60, borderRadius: borderRadius.md, backgroundColor: colors.surface },
  content: { flex: 1, gap: 4 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  name: { ...typography.h4, color: colors.text, flex: 1 },
  category: { fontSize: 12, color: colors.textSecondary },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  location: { ...typography.caption, color: colors.textMuted, flex: 1 },
  deliveryBadge: {
    backgroundColor: colors.successLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: borderRadius.full,
  },
  deliveryText: { fontSize: 10, fontWeight: '600', color: colors.success },
  closeBtn: { padding: spacing.xs },
});
