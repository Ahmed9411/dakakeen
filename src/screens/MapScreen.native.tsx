import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import { colors, spacing, borderRadius, typography, shadows } from '../constants/theme';
import { CATEGORIES, COUNTRIES } from '../constants/categories';
import {
  getBusinessesByScope,
  inferCountryFromCity,
  type BusinessScope,
} from '../services/api';
import { StarRating } from '../components/StarRating';
import { useAuth } from '../contexts/AuthContext';
import type { Business } from '../types';

// Conditional map import for platforms that support it
let MapView: any = null;
let Marker: any = null;
try {
  const Maps = require('react-native-maps');
  MapView = Maps.default;
  Marker = Maps.Marker;
} catch {}

const HAS_MAPS = MapView !== null && Platform.OS !== 'web';

interface Region {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

const DEFAULT_REGION: Region = {
  latitude: 51.5074,
  longitude: -0.1278,
  latitudeDelta: 8,
  longitudeDelta: 8,
};

// Above this latDelta we cluster aggressively; below it we render individual
// markers. Keep aligned with the grid divisor below.
const CLUSTER_LATDELTA_THRESHOLD = 0.25;
const CLUSTER_GRID = 6;

const MARKER_LIMIT = 300;
const SCOPE_LADDER: BusinessScope[] = ['city', 'country', 'nearby', 'worldwide'];

// Pre-computed lookup: ISO country code → list of "nearby" ISO codes
// (same `region` group in COUNTRIES). For a French user this expands to
// every European country we know about; for a US user it includes Canada.
const NEARBY_BY_COUNTRY: Record<string, string[]> = (() => {
  const map: Record<string, string[]> = {};
  for (const c of COUNTRIES) {
    const peers = COUNTRIES.filter(o => o.region === c.region).map(o => o.code);
    map[c.code] = peers;
  }
  return map;
})();

const SCOPE_LABEL: Record<BusinessScope, string> = {
  city:      'My City',
  country:   'My Country',
  nearby:    'Nearby',
  worldwide: 'Worldwide',
};

// Session-scoped geocoding cache so we don't re-resolve "Paris, France" on
// every fetch. Value is null when geocoding has failed, so we don't retry.
// Module-scope (not state) so it survives across renders within the session.
const geocodeCache = new Map<string, { lat: number; lng: number } | null>();

export default function MapScreen() {
  const mapRef = useRef<any>(null);
  const { profile } = useAuth();

  const [region, setRegion] = useState<Region>(DEFAULT_REGION);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [selected, setSelected] = useState<Business | null>(null);

  // Requested scope — what the user (or initial heuristic) asked for.
  const [requestedScope, setRequestedScope] = useState<BusinessScope>('city');
  // Applied scope — what we actually used after auto-expansion.
  const [appliedScope, setAppliedScope] = useState<BusinessScope>('city');

  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [userCity, setUserCity] = useState<string | null>(null);
  const [userCountry, setUserCountry] = useState<string | null>(null); // ISO-2 code

  // Build the scope query for a given tier given what we know about the user.
  // requireCoords=false — we want shops back even if they're missing
  // coords, so we can geocode them client-side before rendering. Without
  // this, every Paris shop created before the create-flow geocoder
  // landed would be silently filtered out at the SQL layer.
  const buildScopeQuery = useCallback(
    (scope: BusinessScope, category: string | null) => {
      const nearbyCodes = userCountry ? NEARBY_BY_COUNTRY[userCountry] : undefined;
      return {
        scope,
        countryCode: userCountry ?? undefined,
        city:        userCity    ?? undefined,
        nearbyCountryCodes: nearbyCodes,
        category:    category ?? undefined,
        limit:       MARKER_LIMIT,
        requireCoords: false,
      };
    },
    [userCity, userCountry],
  );

  // Resolve missing coordinates by geocoding (city, country) once per
  // unique pair, keyed in a session-scoped cache. Mutates `items` in place
  // and returns the subset that ended up with usable coords. Anything
  // still missing coords after this is logged and dropped.
  const enrichWithCoords = useCallback(async (items: Business[]): Promise<Business[]> => {
    const ready: Business[] = [];
    const needsGeocoding: Business[] = [];

    for (const b of items) {
      if (b.latitude != null && b.longitude != null) {
        ready.push(b);
      } else if (b.city) {
        needsGeocoding.push(b);
      } else {
        console.warn(
          `[map] hiding shop "${b.shop_name}" (id=${b.id}): no coordinates and no city to geocode.`,
        );
      }
    }

    if (needsGeocoding.length === 0) return ready;

    // De-dup by (city, country) so 50 Paris shops cost one geocoder call.
    const uniqueKeys = new Map<string, Business>();
    for (const b of needsGeocoding) {
      const key = `${b.city}|${b.country ?? ''}`.toLowerCase();
      if (!uniqueKeys.has(key)) uniqueKeys.set(key, b);
    }

    await Promise.all(Array.from(uniqueKeys.entries()).map(async ([key, sample]) => {
      if (geocodeCache.has(key)) return;
      const q = sample.country ? `${sample.city}, ${sample.country}` : sample.city;
      try {
        const hits = await Location.geocodeAsync(q);
        if (hits[0]) {
          geocodeCache.set(key, { lat: hits[0].latitude, lng: hits[0].longitude });
        } else {
          geocodeCache.set(key, null);
          console.warn(`[map] geocode returned 0 results for "${q}"`);
        }
      } catch (e) {
        geocodeCache.set(key, null);
        console.warn(`[map] geocode failed for "${q}":`, e);
      }
    }));

    for (const b of needsGeocoding) {
      const key = `${b.city}|${b.country ?? ''}`.toLowerCase();
      const hit = geocodeCache.get(key);
      if (hit) {
        ready.push({ ...b, latitude: hit.lat, longitude: hit.lng });
      } else {
        console.warn(
          `[map] hiding shop "${b.shop_name}" (id=${b.id}): could not geocode "${b.city}, ${b.country ?? ''}".`,
        );
      }
    }

    return ready;
  }, []);

  // ── Fetch with auto-fallback ladder ─────────────────────────────────────────
  // Walks the ladder starting from `requested`. Returns the first non-empty
  // tier, OR worldwide if nothing matched anywhere. Preserves the user's
  // intent (we don't downgrade their request) but widens it transparently.
  const fetchWithFallback = useCallback(
    async (requested: BusinessScope, category: string | null) => {
      setLoading(true);

      // If the user is missing the data needed for a given tier, skip ahead.
      // (e.g. tap "My City" but GPS denied + no profile city → start at
      //  whatever's actually answerable.)
      const startIdx = Math.max(
        SCOPE_LADDER.indexOf(requested),
        firstAnswerableScopeIndex(userCity, userCountry),
      );

      for (let i = startIdx; i < SCOPE_LADDER.length; i++) {
        const tier = SCOPE_LADDER[i];
        // Skip tiers we have no inputs for.
        if (tier === 'city'    && !userCity)    continue;
        if (tier === 'country' && !userCountry) continue;
        if (tier === 'nearby'  && !userCountry) continue;

        const { data: raw } = await getBusinessesByScope(buildScopeQuery(tier, category));
        // Enrich missing coords by geocoding (city, country) before we
        // decide this tier was empty — otherwise a tier with 50 Paris
        // shops that all lack coords would look "empty" and we'd widen.
        const data = await enrichWithCoords(raw);

        if (raw.length > 0 && data.length === 0) {
          console.warn(
            `[map] tier ${tier} returned ${raw.length} shops but none had ` +
            `usable coordinates after geocoding — widening to next tier.`,
          );
        }

        if (data.length > 0) {
          setBusinesses(data);
          setAppliedScope(tier);
          setLoading(false);
          fitMapToBusinesses(data);
          return;
        }
      }

      // Nothing matched anywhere — final fallback is an empty worldwide view.
      setBusinesses([]);
      setAppliedScope('worldwide');
      setLoading(false);
    },
    [buildScopeQuery, enrichWithCoords, userCity, userCountry],
  );

  // ── Initial load: GPS → reverse-geocode → city/country/world ladder ────────
  useEffect(() => {
    let cancelled = false;

    (async () => {
      let coords: { lat: number; lng: number } | null = null;
      let city: string | null = null;
      let country: string | null = null;

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        try {
          const loc = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          coords = { lat: loc.coords.latitude, lng: loc.coords.longitude };
          if (cancelled) return;
          setUserCoords(coords);

          try {
            const places = await Location.reverseGeocodeAsync({
              latitude: coords.lat,
              longitude: coords.lng,
            });
            const place = places[0];
            if (place) {
              city    = place.city ?? place.subregion ?? null;
              country = place.isoCountryCode ?? null;
            }
          } catch {
            /* geocoding is best-effort */
          }
        } catch {
          /* GPS read failed */
        }
      }

      // Fallback 1: profile.city (when GPS denied or geocoding failed).
      if (!city && profile?.city) {
        city = profile.city;
      }
      // Fallback 2: infer country from city via DB (we have no profile.country).
      if (!country && city) {
        country = await inferCountryFromCity(city);
      }

      if (cancelled) return;
      setUserCity(city);
      setUserCountry(country);

      // Initial requested scope: pick the most specific tier we can answer.
      const initial: BusinessScope =
        city ? 'city' : country ? 'country' : 'worldwide';
      setRequestedScope(initial);

      // Animate map to the user's coords if we have them; otherwise stay on
      // DEFAULT_REGION until results arrive (fitMapToBusinesses will move it).
      if (coords) {
        const r: Region = {
          latitude:  coords.lat,
          longitude: coords.lng,
          latitudeDelta:  0.4,
          longitudeDelta: 0.4,
        };
        setRegion(r);
        mapRef.current?.animateToRegion(r, 600);
      }
    })();

    return () => { cancelled = true; };
    // We only want this on first mount; subsequent loads go through the
    // `requestedScope`/`activeCategory` effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Run a fetch every time the request OR the user inputs change.
  // Deliberately depends on userCity/userCountry so we wait for them to
  // resolve before the first fetch runs — avoids an empty initial render.
  useEffect(() => {
    fetchWithFallback(requestedScope, activeCategory);
  }, [requestedScope, activeCategory, userCity, userCountry, fetchWithFallback]);

  // ── Helpers ────────────────────────────────────────────────────────────────
  const fitMapToBusinesses = useCallback((items: Business[]) => {
    if (!mapRef.current) return;
    const coords = items
      .filter(b => b.latitude != null && b.longitude != null)
      .map(b => ({ latitude: b.latitude!, longitude: b.longitude! }));
    if (coords.length === 0) return;

    if (coords.length === 1) {
      mapRef.current.animateToRegion({
        latitude:  coords[0].latitude,
        longitude: coords[0].longitude,
        latitudeDelta:  0.1,
        longitudeDelta: 0.1,
      }, 500);
      return;
    }

    mapRef.current.fitToCoordinates?.(coords, {
      edgePadding: { top: 180, right: 60, bottom: 220, left: 60 },
      animated: true,
    });
  }, []);

  const goToMyLocation = useCallback(async () => {
    let coords = userCoords;
    if (!coords) {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Location needed', 'Allow location access to use this.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      coords = { lat: loc.coords.latitude, lng: loc.coords.longitude };
      setUserCoords(coords);
    }
    mapRef.current?.animateToRegion({
      latitude:  coords.lat,
      longitude: coords.lng,
      latitudeDelta:  0.1,
      longitudeDelta: 0.1,
    }, 500);
  }, [userCoords]);

  // ── Filtering / clustering ─────────────────────────────────────────────────
  // Category filter is server-side, so `businesses` is already filtered.
  const visibleBusinesses = businesses;

  const clusters = useMemo(
    () => clusterByGrid(visibleBusinesses, region),
    [visibleBusinesses, region],
  );

  const handleMarkerPress = (biz: Business) => {
    setSelected(biz);
    if (biz.latitude != null && biz.longitude != null) {
      mapRef.current?.animateToRegion({
        latitude:  biz.latitude  - region.latitudeDelta * 0.15,
        longitude: biz.longitude,
        latitudeDelta:  Math.min(region.latitudeDelta,  0.05),
        longitudeDelta: Math.min(region.longitudeDelta, 0.05),
      }, 350);
    }
  };

  const handleClusterPress = (cluster: Cluster) => {
    const lats = cluster.items.map(i => i.latitude!);
    const lngs = cluster.items.map(i => i.longitude!);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const latDelta = Math.max((maxLat - minLat) * 1.5, 0.02);
    const lngDelta = Math.max((maxLng - minLng) * 1.5, 0.02);
    mapRef.current?.animateToRegion({
      latitude:  cluster.lat,
      longitude: cluster.lng,
      latitudeDelta:  latDelta,
      longitudeDelta: lngDelta,
    }, 450);
  };

  // ── UI helpers ─────────────────────────────────────────────────────────────
  const fallbackBanner = useMemo(() => {
    if (loading) return null;
    if (appliedScope === requestedScope) return null;

    const scopeName = (s: BusinessScope) => {
      if (s === 'city')    return userCity ?? 'your city';
      if (s === 'country') return countryName(userCountry) ?? 'your country';
      if (s === 'nearby')  return regionName(userCountry) ?? 'nearby countries';
      return 'all countries';
    };

    return `No shops in ${scopeName(requestedScope)} — showing ${scopeName(appliedScope)} instead.`;
  }, [appliedScope, requestedScope, loading, userCity, userCountry]);

  const scopeChips: { key: BusinessScope; label: string; disabled: boolean }[] = [
    { key: 'city',      label: userCity ? `📍 ${userCity}` : 'My City',      disabled: !userCity },
    { key: 'country',   label: userCountry ? `${countryFlag(userCountry) ?? '🏳️'} ${countryName(userCountry) ?? 'My Country'}` : 'My Country', disabled: !userCountry },
    { key: 'nearby',    label: `🌍 ${regionName(userCountry) ?? 'Nearby'}`, disabled: !userCountry },
    { key: 'worldwide', label: '🌐 Worldwide', disabled: false },
  ];

  if (!HAS_MAPS) {
    return (
      <MapFallback
        businesses={visibleBusinesses}
        selected={selected}
        onSelect={setSelected}
      />
    );
  }

  return (
    <View style={styles.root}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFillObject}
        initialRegion={region}
        showsUserLocation
        showsMyLocationButton={false}
        onRegionChangeComplete={(r: Region) => setRegion(r)}
        rotateEnabled
        scrollEnabled
        zoomEnabled
        pitchEnabled
      >
        {clusters.map(c => {
          if (c.items.length > 1) {
            return (
              <Marker
                key={c.id}
                coordinate={{ latitude: c.lat, longitude: c.lng }}
                onPress={() => handleClusterPress(c)}
                tracksViewChanges={false}
              >
                <View style={[styles.cluster, c.items.length > 30 && styles.clusterLg]}>
                  <Text style={styles.clusterText}>{c.items.length}</Text>
                </View>
              </Marker>
            );
          }
          const biz = c.items[0];
          const cat = CATEGORIES.find(cc => cc.id === biz.category_id);
          return (
            <Marker
              key={biz.id}
              coordinate={{ latitude: biz.latitude!, longitude: biz.longitude! }}
              onPress={() => handleMarkerPress(biz)}
              tracksViewChanges={false}
            >
              <View
                style={[
                  styles.marker,
                  { borderColor: cat?.color ?? colors.primary },
                  selected?.id === biz.id && styles.markerActive,
                ]}
              >
                {biz.logo_url ? (
                  <Image source={{ uri: biz.logo_url }} style={styles.markerImg} />
                ) : (
                  <Text style={styles.markerEmoji}>{cat?.icon ?? '🏪'}</Text>
                )}
              </View>
            </Marker>
          );
        })}
      </MapView>

      {/* Top overlays */}
      <SafeAreaView edges={['top']} pointerEvents="box-none">
        <View style={styles.topOverlay}>
          <Text style={styles.mapTitle}>Map View</Text>
          <TouchableOpacity style={styles.locateBtn} onPress={goToMyLocation}>
            <Ionicons name="locate" size={20} color={colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Scope chips — city → country → nearby → worldwide */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scopeChips}
          pointerEvents="box-none"
        >
          {scopeChips.map(chip => {
            const isActive = requestedScope === chip.key;
            return (
              <TouchableOpacity
                key={chip.key}
                style={[
                  styles.scopeChip,
                  isActive && styles.scopeChipActive,
                  chip.disabled && styles.scopeChipDisabled,
                ]}
                onPress={() => !chip.disabled && setRequestedScope(chip.key)}
                disabled={chip.disabled}
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.scopeChipText,
                    isActive && styles.scopeChipTextActive,
                    chip.disabled && styles.scopeChipTextDisabled,
                  ]}
                  numberOfLines={1}
                >
                  {chip.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Auto-fallback banner */}
        {fallbackBanner && (
          <View style={styles.banner}>
            <Ionicons name="information-circle-outline" size={14} color={colors.info} />
            <Text style={styles.bannerText} numberOfLines={2}>{fallbackBanner}</Text>
          </View>
        )}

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
            <Text
              style={[
                styles.categoryChipText,
                !activeCategory && styles.categoryChipTextActive,
              ]}
            >
              All
            </Text>
          </TouchableOpacity>
          {CATEGORIES.slice(0, 8).map(cat => (
            <TouchableOpacity
              key={cat.id}
              style={[styles.categoryChip, activeCategory === cat.id && styles.categoryChipActive]}
              onPress={() => setActiveCategory(prev => (prev === cat.id ? null : cat.id))}
            >
              <Text style={styles.categoryChipEmoji}>{cat.icon}</Text>
              <Text
                style={[
                  styles.categoryChipText,
                  activeCategory === cat.id && styles.categoryChipTextActive,
                ]}
              >
                {cat.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </SafeAreaView>

      {/* Status badge */}
      <View style={styles.countBadge}>
        {loading ? (
          <ActivityIndicator size="small" color={colors.white} />
        ) : visibleBusinesses.length === 0 ? (
          <Text style={styles.countText}>No shops anywhere yet</Text>
        ) : (
          <Text style={styles.countText}>
            {visibleBusinesses.length} shop{visibleBusinesses.length === 1 ? '' : 's'} · {SCOPE_LABEL[appliedScope]}
          </Text>
        )}
      </View>

      {/* Selected business preview */}
      {selected && (
        <BusinessPreview
          business={selected}
          onClose={() => setSelected(null)}
          onOpen={() => router.push(`/shop/${selected.id}`)}
        />
      )}
    </View>
  );
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function firstAnswerableScopeIndex(city: string | null, country: string | null): number {
  if (city)    return SCOPE_LADDER.indexOf('city');
  if (country) return SCOPE_LADDER.indexOf('country');
  return SCOPE_LADDER.indexOf('worldwide');
}

function countryName(code: string | null): string | null {
  if (!code) return null;
  return COUNTRIES.find(c => c.code === code)?.name ?? code;
}

function countryFlag(code: string | null): string | null {
  if (!code) return null;
  return COUNTRIES.find(c => c.code === code)?.flag ?? null;
}

function regionName(countryCode: string | null): string | null {
  if (!countryCode) return null;
  return COUNTRIES.find(c => c.code === countryCode)?.region ?? null;
}

// ─── Clustering ──────────────────────────────────────────────────────────────

interface Cluster {
  id: string;
  lat: number;
  lng: number;
  items: Business[];
}

function clusterByGrid(items: Business[], region: Region): Cluster[] {
  const validItems = items.filter(b => b.latitude != null && b.longitude != null);

  if (region.latitudeDelta < CLUSTER_LATDELTA_THRESHOLD || validItems.length <= 12) {
    return validItems.map(b => ({
      id: b.id,
      lat: b.latitude!,
      lng: b.longitude!,
      items: [b],
    }));
  }

  const cellW = region.longitudeDelta / CLUSTER_GRID;
  const cellH = region.latitudeDelta  / CLUSTER_GRID;
  const minLat = region.latitude  - region.latitudeDelta  / 2;
  const minLng = region.longitude - region.longitudeDelta / 2;

  const buckets = new Map<string, Business[]>();
  for (const b of validItems) {
    const cx = Math.floor((b.longitude! - minLng) / cellW);
    const cy = Math.floor((b.latitude!  - minLat) / cellH);
    const key = `${cx},${cy}`;
    const list = buckets.get(key);
    if (list) list.push(b);
    else buckets.set(key, [b]);
  }

  const clusters: Cluster[] = [];
  buckets.forEach((bucketItems, key) => {
    if (bucketItems.length === 1) {
      const b = bucketItems[0];
      clusters.push({ id: b.id, lat: b.latitude!, lng: b.longitude!, items: [b] });
    } else {
      const lat = bucketItems.reduce((s, b) => s + b.latitude!,  0) / bucketItems.length;
      const lng = bucketItems.reduce((s, b) => s + b.longitude!, 0) / bucketItems.length;
      clusters.push({ id: `cluster-${key}`, lat, lng, items: bucketItems });
    }
  });
  return clusters;
}

// ─── Preview / fallback components ───────────────────────────────────────────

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
  const heroUri = business.cover_url ?? business.logo_url ?? undefined;
  return (
    <View style={previewStyles.container}>
      <TouchableOpacity style={previewStyles.card} onPress={onOpen} activeOpacity={0.9}>
        {heroUri ? (
          <Image source={{ uri: heroUri }} style={previewStyles.image} />
        ) : (
          <View style={[previewStyles.image, previewStyles.imagePlaceholder]}>
            <Text style={{ fontSize: 26 }}>{category?.icon ?? '🏪'}</Text>
          </View>
        )}
        <View style={previewStyles.content}>
          <View style={previewStyles.header}>
            <Text style={previewStyles.name} numberOfLines={1}>{business.shop_name}</Text>
            {business.is_verified && (
              <Ionicons name="checkmark-circle" size={14} color={colors.verified} />
            )}
          </View>
          <Text style={previewStyles.category}>
            {category?.icon} {category?.name}
          </Text>
          <View style={previewStyles.meta}>
            <Ionicons name="location-outline" size={12} color={colors.textMuted} />
            <Text style={previewStyles.location}>{business.city}, {business.country}</Text>
            {business.delivery_available && (
              <View style={previewStyles.deliveryBadge}>
                <Text style={previewStyles.deliveryText}>Delivery</Text>
              </View>
            )}
          </View>
          <StarRating rating={business.rating} reviewCount={business.review_count} size={12} compact />
        </View>
        <TouchableOpacity onPress={onClose} style={previewStyles.closeBtn} hitSlop={8}>
          <Ionicons name="close" size={18} color={colors.textSecondary} />
        </TouchableOpacity>
      </TouchableOpacity>
    </View>
  );
}

function MapFallback({
  businesses,
  selected,
  onSelect,
}: {
  businesses: Business[];
  selected: Business | null;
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
              style={[styles.fallbackCard, selected?.id === biz.id && styles.fallbackCardActive]}
              onPress={() => router.push(`/shop/${biz.id}`)}
              activeOpacity={0.85}
            >
              <View
                style={[
                  styles.fallbackEmoji,
                  { backgroundColor: `${cat?.color ?? colors.primary}15` },
                ]}
              >
                <Text style={{ fontSize: 22 }}>{cat?.icon ?? '🏪'}</Text>
              </View>
              <View style={styles.fallbackContent}>
                <Text style={styles.fallbackName} numberOfLines={1}>{biz.shop_name}</Text>
                <View style={styles.fallbackMeta}>
                  <Ionicons name="location-outline" size={12} color={colors.textMuted} />
                  <Text style={styles.fallbackLocation}>
                    {biz.city}, {biz.country}
                  </Text>
                </View>
                <StarRating
                  rating={biz.rating}
                  reviewCount={biz.review_count}
                  size={11}
                  compact
                />
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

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
  locateBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },

  // Scope chips
  scopeChips: {
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  scopeChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: borderRadius.full,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  scopeChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  scopeChipDisabled: { opacity: 0.45 },
  scopeChipText: { fontSize: 12, fontWeight: '700', color: colors.text },
  scopeChipTextActive: { color: colors.white },
  scopeChipTextDisabled: { color: colors.textMuted },

  // Banner
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.xl,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: borderRadius.md,
    backgroundColor: colors.infoLight,
  },
  bannerText: { flex: 1, fontSize: 12, color: colors.info, fontWeight: '600' },

  // Categories
  categoryChips: {
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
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

  // Single marker
  marker: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    overflow: 'hidden',
    ...shadows.md,
  },
  markerActive: { transform: [{ scale: 1.15 }], borderWidth: 3 },
  markerImg: { width: 36, height: 36, borderRadius: 18 },
  markerEmoji: { fontSize: 18 },

  // Cluster
  cluster: {
    minWidth: 44,
    height: 44,
    paddingHorizontal: 8,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.85)',
    ...shadows.md,
  },
  clusterLg: { minWidth: 56, height: 56, borderRadius: 28 },
  clusterText: { color: colors.white, fontWeight: '800', fontSize: 14 },

  countBadge: {
    position: 'absolute',
    bottom: 180,
    alignSelf: 'center',
    backgroundColor: colors.text,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    opacity: 0.9,
    minWidth: 130,
    alignItems: 'center',
  },
  countText: { fontSize: 12, fontWeight: '600', color: colors.white },

  // Fallback
  fallbackHeader: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
    gap: 4,
  },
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
  image: {
    width: 60,
    height: 60,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
  },
  imagePlaceholder: { alignItems: 'center', justifyContent: 'center' },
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
