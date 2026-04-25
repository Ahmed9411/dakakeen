import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Animated,
  StatusBar,
  Platform,
  FlatList,
  Alert,
  Image,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { CATEGORIES } from '../../src/constants/categories';
import { BusinessCard } from '../../src/components/BusinessCard';
import { ProductCard } from '../../src/components/ProductCard';
import { HomeSkeleton } from '../../src/components/Skeleton';
import { useAuth } from '../../src/contexts/AuthContext';
import { useFavorites } from '../../src/hooks/useFavorites';
import {
  getFeaturedBusinesses,
  getNewBusinesses,
  getProducts,
  getCities,
  getNearbyBusinesses,
  getBusinesses,
} from '../../src/services/api';
import type { Business, Product } from '../../src/types';

// Format a promotion's remaining time as a compact label for the deal card.
function formatExpiry(d: Date): string {
  const ms = d.getTime() - Date.now();
  if (ms <= 0) return 'Ended';
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `Ends in ${Math.max(1, mins)}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Ends in ${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `Ends in ${days}d`;
}

export default function HomeScreen() {
  const { profile, isDemoMode } = useAuth();
  // Single source of truth for which products + shops are favorited by this
  // user. Drives every heart icon on the page; updates live via realtime.
  const { isProductFavorited, toggleProduct } = useFavorites();
  // Live window width — used to size the Best Products 2-column grid responsively.
  const { width: winWidth } = useWindowDimensions();
  // Section horizontal padding is spacing.xl (24) on each side; the grid has a
  // small inner gap so each card is (window - 2*padding - gap) / 2 wide.
  const SECTION_PAD = 24; // matches spacing.xl
  const GRID_GAP = 10;
  const bestCardWidth = (winWidth - SECTION_PAD * 2 - GRID_GAP) / 2;
  const [featured, setFeatured] = useState<Business[]>([]);
  const [newest, setNewest] = useState<Business[]>([]);
  const [bestShops, setBestShops] = useState<Business[]>([]);
  const [bestProducts, setBestProducts] = useState<Product[]>([]);
  const [dailyProducts, setDailyProducts] = useState<Product[]>([]);
  const [forYouProducts, setForYouProducts] = useState<Product[]>([]);
  const [cities, setCities] = useState<{ city: string; country: string; flag: string; count: number }[]>([]);
  const [nearbyBusinesses, setNearbyBusinesses] = useState<Business[]>([]);
  const [deals, setDeals] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCat, setActiveCat] = useState('all');
  const [locationLoading, setLocationLoading] = useState(false);

  const contentOpacity = useRef(new Animated.Value(0)).current;
  const headerTranslate = useRef(new Animated.Value(-8)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(contentOpacity, { toValue: 1, duration: 350, useNativeDriver: true }),
      Animated.spring(headerTranslate, { toValue: 0, useNativeDriver: true, tension: 60, friction: 9 }),
    ]).start();

    let mounted = true;
    Promise.all([
      getFeaturedBusinesses(),
      getNewBusinesses(6),
      getProducts(),
      getCities(),
      // Top-rated shops (separate sort from "Popular" which is admin-curated featured).
      getBusinesses({ sort: 'rating' }),
    ])
      .then(([featuredRes, newestRes, productsRes, citiesRes, bestShopsRes]) => {
        if (!mounted) return;
        setFeatured(featuredRes.data);
        setNewest(newestRes.data);
        setBestShops(bestShopsRes.data.slice(0, 4));
        // getProducts() returns approved products sorted by created_at DESC,
        // so the first slice is the newest. We use that same feed for three
        // sections with different visual densities:
        //   - Best Products       → top 4 (2-col grid hero)
        //   - Products of the Day → top 10 latest (horizontal scroll)
        //   - For You             → next batch (smaller dense cards)
        const allProducts = productsRes.data;
        setBestProducts(allProducts.slice(0, 6));
        setDailyProducts(allProducts.slice(0, 10));
        setForYouProducts(allProducts.slice(6, 14));
        setCities(citiesRes.data);
        // Deals: businesses with active promotions
        const allBiz = [...featuredRes.data, ...newestRes.data];
        const seen = new Set<string>();
        const activeDeals = allBiz.filter(b => {
          if (seen.has(b.id)) return false;
          seen.add(b.id);
          return (
            b.promotion_text &&
            (!b.promotion_expires_at || new Date(b.promotion_expires_at) > new Date())
          );
        });
        setDeals(activeDeals);
        setLoading(false);
      });
    return () => { mounted = false; };
  }, []);

  const fetchNearMe = async () => {
    setLocationLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Location required', 'Enable location access to see nearby shops.');
        setLocationLoading(false);
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { data } = await getNearbyBusinesses(loc.coords.latitude, loc.coords.longitude, 8);
      setNearbyBusinesses(data);
    } catch {
      Alert.alert('Error', 'Could not fetch location. Please try again.');
    }
    setLocationLoading(false);
  };

  const allCategories = [{ id: 'all', name: 'All', icon: '🏠', color: colors.primary }, ...CATEGORIES];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />

      {/* ── Top bar ─────────────────────────────────────────────────────── */}
      <Animated.View style={[styles.topBar, { opacity: contentOpacity, transform: [{ translateY: headerTranslate }] }]}>
        <TouchableOpacity style={styles.locationRow} activeOpacity={0.7}>
          <Ionicons name="location-sharp" size={15} color={colors.primary} />
          <Text style={styles.locationText} numberOfLines={1}>
            {profile?.full_name ? `Hello, ${profile.full_name.split(' ')[0]}` : 'Dakakeen'}
          </Text>
          <Ionicons name="chevron-down" size={13} color={colors.textMuted} />
        </TouchableOpacity>
        <View style={styles.topIcons}>
          <TouchableOpacity style={styles.iconBtn} onPress={() => {}}>
            <Ionicons name="notifications-outline" size={22} color={colors.text} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={() => router.push('/(tabs)/profile')}>
            <Ionicons name="person-circle-outline" size={24} color={colors.text} />
          </TouchableOpacity>
        </View>
      </Animated.View>

      <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
        {/* ── Search bar ────────────────────────────────────────────────── */}
        <Animated.View style={[styles.searchSection, { opacity: contentOpacity }]}>
          <TouchableOpacity
            style={styles.searchBar}
            onPress={() => router.push('/(tabs)/search')}
            activeOpacity={0.85}
          >
            <Ionicons name="search-outline" size={18} color={colors.textMuted} />
            <Text style={styles.searchPlaceholder}>Search shops, products...</Text>
            <View style={styles.searchFilter}>
              <Ionicons name="options-outline" size={16} color={colors.primary} />
            </View>
          </TouchableOpacity>
        </Animated.View>

        {/* ── Best Products (top of the feed, below search bar) ───────────
            Vertical 2-column grid. Always rendered after initial load —
            shows an empty state when no products are available so the
            section never silently disappears. */}
        {!loading && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.bestHeading}>
                <Text style={styles.bestHeadingEmoji}>🏆</Text>
                <Text style={styles.sectionTitle}>Best Products</Text>
              </View>
              <TouchableOpacity onPress={() => router.push('/(tabs)/search')}>
                <Text style={styles.seeAll}>View all</Text>
              </TouchableOpacity>
            </View>
            {bestProducts.length > 0 ? (
              <View style={[styles.bestGrid, { gap: GRID_GAP }]}>
                {bestProducts.slice(0, 4).map((p, i) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    index={i}
                    style={{ width: bestCardWidth }}
                    isFavorited={isProductFavorited(p.id)}
                    onFavorite={() => toggleProduct(p.id)}
                  />
                ))}
              </View>
            ) : (
              <View style={styles.emptyState}>
                <Text style={styles.emptyEmoji}>📦</Text>
                <Text style={styles.emptyTitle}>No products yet</Text>
                <Text style={styles.emptySubtitle}>
                  New shops are joining all the time — check back soon.
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ── Category chips ─────────────────────────────────────────────── */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.catRow}
          style={styles.catScroll}
        >
          {allCategories.map(cat => (
            <TouchableOpacity
              key={cat.id}
              style={[styles.catChip, activeCat === cat.id && styles.catChipActive]}
              onPress={() => {
                setActiveCat(cat.id);
                if (cat.id !== 'all') router.push({ pathname: '/(tabs)/search', params: { category: cat.id } });
              }}
              activeOpacity={0.8}
            >
              <Text style={[styles.catChipText, activeCat === cat.id && styles.catChipTextActive]}>
                {cat.icon} {cat.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* ── Demo mode banner ───────────────────────────────────────────── */}
        {isDemoMode && (
          <View style={styles.demoBanner}>
            <Ionicons name="information-circle-outline" size={14} color={colors.info} />
            <Text style={styles.demoText}>Demo mode — start the API server for live data</Text>
          </View>
        )}

        {loading ? (
          <HomeSkeleton />
        ) : (
          <>
            {/* ── Promo banner ──────────────────────────────────────────── */}
            <TouchableOpacity
              style={styles.promoBanner}
              onPress={() => router.push('/business/create')}
              activeOpacity={0.92}
            >
              <View style={styles.promoLeft}>
                <Text style={styles.promoTag}>For you</Text>
                <Text style={styles.promoTitle}>List your Sudanese shop</Text>
                <Text style={styles.promoSub}>Join 200+ businesses on Dakakeen</Text>
                <View style={styles.promoBtn}>
                  <Text style={styles.promoBtnText}>Get started →</Text>
                </View>
              </View>
              <View style={styles.promoRight}>
                <Text style={styles.promoEmoji}>🏪</Text>
              </View>
            </TouchableOpacity>

            {/* ── Near Me ───────────────────────────────────────────────── */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Near Me</Text>
                <TouchableOpacity
                  style={styles.nearMeBtn}
                  onPress={fetchNearMe}
                  disabled={locationLoading}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={locationLoading ? 'reload-outline' : 'location-outline'}
                    size={13}
                    color={colors.primary}
                  />
                  <Text style={styles.nearMeBtnText}>
                    {locationLoading ? 'Locating…' : nearbyBusinesses.length ? 'Refresh' : 'Find shops'}
                  </Text>
                </TouchableOpacity>
              </View>

              {nearbyBusinesses.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.nearbyRowH}
                >
                  {nearbyBusinesses.slice(0, 12).map(biz => (
                    <TouchableOpacity
                      key={biz.id}
                      style={styles.nearbyMiniCard}
                      onPress={() => router.push(`/shop/${biz.id}`)}
                      activeOpacity={0.85}
                    >
                      <View style={styles.nearbyMiniLogoWrap}>
                        <Image
                          source={{ uri: biz.logo_url ?? biz.cover_url }}
                          style={styles.nearbyMiniLogo}
                        />
                        {biz.distance !== undefined && (
                          <View style={styles.nearbyMiniDistance}>
                            <Text style={styles.nearbyMiniDistanceTxt}>
                              {biz.distance < 1
                                ? `${(biz.distance * 1000).toFixed(0)}m`
                                : `${biz.distance.toFixed(1)}km`}
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.nearbyMiniName} numberOfLines={1}>
                        {biz.shop_name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              ) : (
                <TouchableOpacity style={styles.nearMeEmpty} onPress={fetchNearMe} activeOpacity={0.8}>
                  <Ionicons name="location-outline" size={28} color={colors.border} />
                  <Text style={styles.nearMeEmptyTitle}>Discover shops near you</Text>
                  <Text style={styles.nearMeEmptyText}>Tap to enable location and find Sudanese businesses nearby</Text>
                  <View style={styles.nearMeEmptyBtn}>
                    <Text style={styles.nearMeEmptyBtnText}>Enable Location</Text>
                  </View>
                </TouchableOpacity>
              )}
            </View>

            {/* ── Products of the Day — latest products from all shops ──── */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={styles.dealsHeading}>
                  <Text style={styles.dealsHeadingEmoji}>🔥</Text>
                  <View>
                    <Text style={styles.sectionTitle}>Products of the Day</Text>
                    <Text style={styles.dealsSubtitle}>The latest products added by shop owners</Text>
                  </View>
                </View>
                <TouchableOpacity onPress={() => router.push('/(tabs)/search')}>
                  <Text style={styles.seeAll}>View all</Text>
                </TouchableOpacity>
              </View>
              {dailyProducts.length === 0 ? (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyEmoji}>📦</Text>
                  <Text style={styles.emptyTitle}>No products yet</Text>
                  <Text style={styles.emptySubtitle}>
                    Newly added products will appear here as shops join.
                  </Text>
                </View>
              ) : (
                <FlatList
                  data={dailyProducts}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.productRow}
                  keyExtractor={item => item.id}
                  renderItem={({ item, index }) => (
                    <ProductCard
                      product={item}
                      index={index}
                      style={styles.productCardFixed}
                      isFavorited={isProductFavorited(item.id)}
                      onFavorite={() => toggleProduct(item.id)}
                    />
                  )}
                />
              )}
            </View>

            {/* ── For You ──────────────────────────────────────────────── */}
            {forYouProducts.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>For You</Text>
                  <TouchableOpacity onPress={() => router.push('/(tabs)/search')}>
                    <Text style={styles.seeAll}>View all</Text>
                  </TouchableOpacity>
                </View>
                <FlatList
                  data={forYouProducts}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.productRow}
                  keyExtractor={item => item.id}
                  renderItem={({ item, index }) => (
                    <ProductCard
                      product={item}
                      index={index}
                      style={styles.forYouProductCard}
                      isFavorited={isProductFavorited(item.id)}
                      onFavorite={() => toggleProduct(item.id)}
                    />
                  )}
                />
              </View>
            )}

            {/* ── Popular Shops — vertical 2-column grid ────────────────── */}
            {featured.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Popular shops</Text>
                  <TouchableOpacity onPress={() => router.push('/(tabs)/search')}>
                    <Text style={styles.seeAll}>View all</Text>
                  </TouchableOpacity>
                </View>
                <View style={[styles.bestGrid, { gap: GRID_GAP }]}>
                  {featured.slice(0, 4).map((biz, i) => (
                    <BusinessCard
                      key={biz.id}
                      business={biz}
                      variant="grid"
                      index={i}
                      style={{ width: bestCardWidth }}
                    />
                  ))}
                </View>
              </View>
            )}

            {/* ── Top Cities ───────────────────────────────────────────── */}
            {cities.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Browse by city</Text>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.citiesRow}>
                  {cities.map(c => (
                    <TouchableOpacity
                      key={c.city}
                      style={styles.cityCard}
                      onPress={() => router.push({ pathname: '/(tabs)/search', params: { city: c.city } })}
                      activeOpacity={0.82}
                    >
                      <Text style={styles.cityFlag}>{c.flag}</Text>
                      <Text style={styles.cityName}>{c.city}</Text>
                      <Text style={styles.cityCount}>{c.count} shops</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* ── Best Shops — top-rated shops, vertical 2-column grid ──── */}
            {bestShops.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <View style={styles.bestHeading}>
                    <Text style={styles.bestHeadingEmoji}>⭐</Text>
                    <Text style={styles.sectionTitle}>Best Shops</Text>
                  </View>
                  <TouchableOpacity onPress={() => router.push('/(tabs)/search')}>
                    <Text style={styles.seeAll}>View all</Text>
                  </TouchableOpacity>
                </View>
                <View style={[styles.bestGrid, { gap: GRID_GAP }]}>
                  {bestShops.map((biz, i) => (
                    <BusinessCard
                      key={biz.id}
                      business={biz}
                      variant="grid"
                      index={i}
                      style={{ width: bestCardWidth }}
                    />
                  ))}
                </View>
              </View>
            )}

            {/* ── New Shops — vertical 2-column grid ────────────────────── */}
            {newest.length > 0 && (
              <View style={[styles.section, { marginBottom: spacing.xxxl }]}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>New shops</Text>
                  <TouchableOpacity onPress={() => router.push('/(tabs)/search')}>
                    <Text style={styles.seeAll}>View all</Text>
                  </TouchableOpacity>
                </View>
                <View style={[styles.bestGrid, { gap: GRID_GAP }]}>
                  {newest.map((biz, i) => (
                    <BusinessCard
                      key={biz.id}
                      business={biz}
                      variant="grid"
                      index={i}
                      style={{ width: bestCardWidth }}
                    />
                  ))}
                </View>
              </View>
            )}
          </>
        )}

        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },

  // Top bar
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    backgroundColor: colors.background,
  },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 },
  locationText: { fontSize: 14, fontWeight: '600', color: colors.text, maxWidth: 180 },
  topIcons: { flexDirection: 'row', gap: spacing.xs },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },

  // Search
  searchSection: { paddingHorizontal: spacing.xl, paddingBottom: spacing.lg },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.lg,
    paddingVertical: 13,
  },
  searchPlaceholder: { flex: 1, fontSize: 14, color: colors.textMuted },
  searchFilter: {
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: colors.primaryLight,
    alignItems: 'center', justifyContent: 'center',
  },

  // Category chips
  catScroll: { marginBottom: spacing.lg },
  catRow: { paddingHorizontal: spacing.xl, gap: spacing.sm },
  catChip: {
    paddingHorizontal: spacing.lg, paddingVertical: 8,
    borderRadius: borderRadius.full,
    backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border,
  },
  catChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  catChipText: { fontSize: 13, fontWeight: '500', color: colors.textSecondary },
  catChipTextActive: { color: colors.white, fontWeight: '600' },

  // Demo banner
  demoBanner: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.infoLight, marginHorizontal: spacing.xl,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    borderRadius: borderRadius.md, marginBottom: spacing.lg,
  },
  demoText: { fontSize: 12, color: colors.info, flex: 1 },

  // Promo banner
  promoBanner: {
    marginHorizontal: spacing.xl,
    marginBottom: spacing.xl,
    backgroundColor: colors.primary,
    borderRadius: borderRadius.xl,
    padding: spacing.xl,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  promoLeft: { flex: 1, gap: 6 },
  promoTag: {
    fontSize: 11, fontWeight: '700', color: colors.accent,
    textTransform: 'uppercase', letterSpacing: 0.8,
  },
  promoTitle: { fontSize: 18, fontWeight: '800', color: colors.white, lineHeight: 24 },
  promoSub: { fontSize: 12, color: 'rgba(255,255,255,0.75)' },
  promoBtn: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: spacing.md, paddingVertical: 6,
    borderRadius: borderRadius.full, marginTop: 4,
  },
  promoBtnText: { fontSize: 13, fontWeight: '700', color: colors.white },
  promoRight: { alignItems: 'center', justifyContent: 'center', paddingLeft: spacing.lg },
  promoEmoji: { fontSize: 52 },

  // Sections — tighter rhythm so more content shows above the fold
  section: { marginBottom: spacing.xl },
  sectionHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.xl, marginBottom: spacing.md,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  seeAll: { fontSize: 13, fontWeight: '600', color: colors.primary },

  // Best Products heading
  bestHeading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bestHeadingEmoji: { fontSize: 18 },

  // Empty-state used by sections that should always be visible
  emptyState: {
    marginHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.xl,
    borderRadius: borderRadius.xl,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderStyle: 'dashed',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surface,
  },
  emptyEmoji: { fontSize: 32, marginBottom: 4 },
  emptyTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  emptySubtitle: { fontSize: 12, color: colors.textMuted, textAlign: 'center', lineHeight: 18 },

  // Near Me — compact horizontal scroll of mini shop cards
  nearMeBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.md, paddingVertical: 5,
    borderRadius: borderRadius.full,
  },
  nearMeBtnText: { fontSize: 12, fontWeight: '600', color: colors.primary },
  nearbyRowH: {
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
  },
  // Avatar-circle style at 48 px — round logo with shop name beneath, like
  // a stories row. Distance pill overlays the logo's bottom-right corner.
  nearbyMiniCard: {
    width: 56, // slightly wider than the 48 logo so 1-line names center cleanly
    alignItems: 'center',
    gap: 4,
  },
  nearbyMiniLogoWrap: {
    width: 48,
    height: 48,
    position: 'relative',
  },
  nearbyMiniLogo: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: colors.surface,
    borderWidth: 1.5, borderColor: colors.border,
  },
  nearbyMiniName: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
  nearbyMiniDistance: {
    position: 'absolute',
    bottom: -4, right: -6,
    backgroundColor: colors.primary,
    paddingHorizontal: 4, paddingVertical: 1,
    borderRadius: borderRadius.full,
    borderWidth: 1.5, borderColor: colors.background,
  },
  nearbyMiniDistanceTxt: { fontSize: 8, fontWeight: '800', color: colors.white },
  nearMeEmpty: {
    marginHorizontal: spacing.xl,
    borderRadius: borderRadius.xl,
    borderWidth: 1.5, borderColor: colors.border, borderStyle: 'dashed',
    padding: spacing.xl,
    alignItems: 'center', gap: spacing.sm,
  },
  nearMeEmptyTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  nearMeEmptyText: { fontSize: 13, color: colors.textMuted, textAlign: 'center', lineHeight: 20 },
  nearMeEmptyBtn: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.xl, paddingVertical: 8,
    borderRadius: borderRadius.full, borderWidth: 1, borderColor: colors.primary, marginTop: spacing.sm,
  },
  nearMeEmptyBtnText: { fontSize: 13, fontWeight: '600', color: colors.primary },

  // ── Deals (Price of the Day) ───────────────────────────────────────────────
  dealsHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dealsHeadingEmoji: { fontSize: 24 },
  dealsSubtitle: { fontSize: 12, color: colors.textMuted, marginTop: 2 },

  dealCard: {
    width: 280,
    minHeight: 200,
    borderRadius: 24,
    padding: spacing.lg,
    gap: spacing.md,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'space-between',
    ...shadows.lg,
  },
  // Decorative gradient overlays — give the card a soft "spotlight" feel.
  dealBlobLg: {
    position: 'absolute',
    top: -50, right: -50,
    width: 160, height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  dealBlobSm: {
    position: 'absolute',
    bottom: -30, left: -20,
    width: 90, height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },

  dealTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dealBadge: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  dealBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.white,
    letterSpacing: 0.6,
  },
  dealExpiry: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(0,0,0,0.28)',
    paddingHorizontal: 8, paddingVertical: 4,
    borderRadius: borderRadius.full,
  },
  dealExpiryUrgent: {
    backgroundColor: 'rgba(0,0,0,0.4)',
    borderWidth: 1,
    borderColor: colors.warning,
  },
  dealExpiryText: { fontSize: 10, fontWeight: '700', color: colors.white },

  dealText: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.white,
    lineHeight: 24,
    letterSpacing: 0.2,
    textShadowColor: 'rgba(0,0,0,0.25)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },

  dealFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  dealShopRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dealShopLogo: {
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  dealShopLogoEmpty: { alignItems: 'center', justifyContent: 'center' },
  dealShopName: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.95)',
    flex: 1,
  },
  dealCtaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: borderRadius.full,
  },
  dealCtaText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: 0.3,
  },

  // Products — denser layout, more cards visible per scroll
  productRow: { paddingHorizontal: spacing.xl, gap: spacing.sm },
  productCardFixed: { width: 130 }, // generic / Popular shops fallback
  // Best Products — vertical 2-column grid below the search bar
  bestGrid: {
    paddingHorizontal: spacing.xl,
    flexDirection: 'row',
    flexWrap: 'wrap',
    // gap is set inline so it can match the JS-side width calc
  },
  // For You — smallest, denser feed lower on the page
  forYouProductCard: { width: 60 },
  featuredCardFixed: { marginRight: spacing.md },

  // Cities
  citiesRow: { paddingHorizontal: spacing.xl, gap: spacing.md },
  cityCard: {
    width: 88, height: 88,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    alignItems: 'center', justifyContent: 'center', gap: 3,
  },
  cityFlag: { fontSize: 26 },
  cityName: { fontSize: 12, fontWeight: '700', color: colors.text },
  cityCount: { fontSize: 10, color: colors.textMuted },

  // Shop list
  shopList: { paddingHorizontal: spacing.xl, gap: spacing.sm },
});
