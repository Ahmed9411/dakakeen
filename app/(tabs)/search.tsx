import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Modal,
  Switch,
  TextInput,
  useWindowDimensions,
  Animated,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { CATEGORIES, COUNTRIES } from '../../src/constants/categories';
import { searchCities, POPULAR_CITIES, type WorldCity } from '../../src/constants/cities';
import { BusinessCardSkeleton, ProductCardSkeleton } from '../../src/components/Skeleton';
import { BusinessCard } from '../../src/components/BusinessCard';
import { ProductCard } from '../../src/components/ProductCard';
import { getBusinesses, getProducts } from '../../src/services/api';
import type { Business, Product, SearchFilters } from '../../src/types';

type Tab = 'shops' | 'products';

// Cities shown in the "Browse by city" discovery row
const DISCOVERY_CITIES = POPULAR_CITIES.slice(0, 14);

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function SearchScreen() {
  const params = useLocalSearchParams<{ category?: string; city?: string }>();
  const { width } = useWindowDimensions();

  const [query,        setQuery]        = useState('');
  const [activeTab,    setActiveTab]    = useState<Tab>('shops');
  const [showFilters,  setShowFilters]  = useState(false);
  const [filters,      setFilters]      = useState<SearchFilters>({
    category: params.category,
    city: params.city,
    sort: 'newest',
  });
  const [shops,         setShops]        = useState<Business[]>([]);
  const [products,      setProducts]     = useState<Product[]>([]);
  const [loadingShops,  setLoadingShops] = useState(false);
  const [loadingProds,  setLoadingProds] = useState(false);
  const [showAll,       setShowAll]      = useState(false); // "Browse all" triggered from discovery

  const queryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Responsive column counts ──────────────────────────────────────────────
  const isWide       = width >= 768;
  const isExtraWide  = width >= 1024;
  const shopCols     = isExtraWide ? 2 : 1;                    // shops: list on phones, 2-col on tablets
  const productCols  = isExtraWide ? 4 : isWide ? 3 : 2;      // products: 2 → 3 → 4
  const CARD_GAP     = spacing.md;
  const H_PAD        = spacing.xl * 2;
  const productCardW = (width - H_PAD - CARD_GAP * (productCols - 1)) / productCols;

  // ── Discovery mode: no query, no filters, and user hasn't tapped "Browse all" ─
  const isDiscovery = !showAll && !query.trim() && !filters.category && !filters.country &&
    !filters.city && !filters.delivery_available && !filters.open_now &&
    (!filters.sort || filters.sort === 'newest');

  const loadShops = useCallback(async (q: string, f: SearchFilters) => {
    setLoadingShops(true);
    const { data } = await getBusinesses({ ...f, query: q || undefined });
    // client-side open_now filter (can't be done server-side without current time)
    const filtered = f.open_now ? data.filter(isOpenNow) : data;
    setShops(filtered);
    setLoadingShops(false);
  }, []);

  const loadProducts = useCallback(async (q: string, f: SearchFilters) => {
    setLoadingProds(true);
    const { data } = await getProducts({ ...f, query: q || undefined });
    setProducts(data);
    setLoadingProds(false);
  }, []);

  useEffect(() => {
    if (isDiscovery) return; // don't auto-fetch on discovery mode
    if (queryTimer.current) clearTimeout(queryTimer.current);
    queryTimer.current = setTimeout(() => {
      loadShops(query, filters);
      loadProducts(query, filters);
    }, 300);
    return () => { if (queryTimer.current) clearTimeout(queryTimer.current); };
  }, [query, filters, isDiscovery, loadShops, loadProducts]);

  const activeCategory = CATEGORIES.find(c => c.id === filters.category);
  const hasFilters = !!(
    filters.category || filters.country || filters.city ||
    filters.delivery_available || filters.open_now ||
    (filters.sort && filters.sort !== 'newest') ||
    filters.min_price !== undefined || filters.max_price !== undefined
  );

  // ── Open-now helper (client-side) ─────────────────────────────────────────
  const isOpenNow = (business: Business): boolean => {
    if (!business.opening_hours) return false;
    const days = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'] as const;
    const todayKey = days[new Date().getDay()];
    const hours = business.opening_hours[todayKey];
    if (!hours || hours.closed) return false;
    const now = new Date();
    const [oh, om] = hours.open.split(':').map(Number);
    const [ch, cm] = hours.close.split(':').map(Number);
    const nowMins = now.getHours() * 60 + now.getMinutes();
    return nowMins >= oh * 60 + om && nowMins < ch * 60 + cm;
  };

  const applyFilter = (patch: Partial<SearchFilters>) => {
    setShowAll(false);
    setFilters(f => ({ ...f, ...patch }));
  };
  const clearFilters = () => { setFilters({ sort: 'newest' }); setShowAll(false); };

  // ─ Tab indicator animation ─────────────────────────────────────────────────
  const tabAnim = useRef(new Animated.Value(0)).current;
  const switchTab = (tab: Tab) => {
    setActiveTab(tab);
    Animated.spring(tabAnim, {
      toValue: tab === 'shops' ? 0 : 1,
      useNativeDriver: true,
      tension: 120, friction: 10,
    }).start();
  };
  const tabIndicatorX = tabAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, (width - spacing.xl * 2 - 8) / 2],
  });

  return (
    <SafeAreaView style={s.root} edges={['top']}>

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <View style={s.header}>
        <View style={s.headerRow}>
          <Text style={s.headerTitle}>Explore</Text>
          {hasFilters && (
            <TouchableOpacity style={s.clearAllBtn} onPress={clearFilters}>
              <Text style={s.clearAllTxt}>Clear filters</Text>
            </TouchableOpacity>
          )}
        </View>
        <View style={s.searchRow}>
          <View style={s.searchBarWrap}>
            <Ionicons name="search-outline" size={18} color={colors.textMuted} style={s.searchIcon} />
            <TextInput
              style={s.searchInput}
              placeholder="Search shops, products, cities…"
              placeholderTextColor={colors.textMuted}
              value={query}
              onChangeText={setQuery}
              returnKeyType="search"
              autoCapitalize="none"
            />
            {query.length > 0 && (
              <TouchableOpacity onPress={() => setQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity
            style={[s.filterBtn, hasFilters && s.filterBtnActive]}
            onPress={() => setShowFilters(true)}
          >
            <Ionicons name="options-outline" size={20} color={hasFilters ? colors.white : colors.primary} />
            {hasFilters && (
              <View style={s.filterDot}>
                <Text style={s.filterDotTxt}>
                  {[
                    filters.category, filters.country, filters.city,
                    filters.delivery_available, filters.open_now,
                    filters.sort && filters.sort !== 'newest' ? filters.sort : undefined,
                    filters.min_price !== undefined ? 'price' : undefined,
                  ].filter(Boolean).length}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Active filter chips */}
        {hasFilters && (
          <ScrollView
            horizontal showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.chips}
          >
            {(filters.categories?.length ?? 0) > 0
              ? filters.categories!.map(cid => {
                  const cat = CATEGORIES.find(c => c.id === cid);
                  if (!cat) return null;
                  return (
                    <TouchableOpacity
                      key={cid}
                      style={s.chip}
                      onPress={() => {
                        const next = (filters.categories ?? []).filter(x => x !== cid);
                        applyFilter({ categories: next.length ? next : undefined, category: next[0] });
                      }}
                    >
                      <Text style={s.chipTxt}>{cat.icon} {cat.name}</Text>
                      <Ionicons name="close" size={11} color={colors.primary} />
                    </TouchableOpacity>
                  );
                })
              : filters.category && (
                <TouchableOpacity style={s.chip} onPress={() => applyFilter({ category: undefined })}>
                  <Text style={s.chipTxt}>{activeCategory?.icon} {activeCategory?.name}</Text>
                  <Ionicons name="close" size={11} color={colors.primary} />
                </TouchableOpacity>
              )}
            {filters.country && (
              <TouchableOpacity style={s.chip} onPress={() => applyFilter({ country: undefined })}>
                <Text style={s.chipTxt}>
                  {COUNTRIES.find(c => c.code === filters.country)?.flag}{' '}
                  {COUNTRIES.find(c => c.code === filters.country)?.name}
                </Text>
                <Ionicons name="close" size={11} color={colors.primary} />
              </TouchableOpacity>
            )}
            {filters.city && (
              <TouchableOpacity style={s.chip} onPress={() => applyFilter({ city: undefined })}>
                <Text style={s.chipTxt}>📍 {filters.city}</Text>
                <Ionicons name="close" size={11} color={colors.primary} />
              </TouchableOpacity>
            )}
            {filters.delivery_available && (
              <TouchableOpacity style={s.chip} onPress={() => applyFilter({ delivery_available: false })}>
                <Text style={s.chipTxt}>🚴 Delivery</Text>
                <Ionicons name="close" size={11} color={colors.primary} />
              </TouchableOpacity>
            )}
            {filters.open_now && (
              <TouchableOpacity style={s.chip} onPress={() => applyFilter({ open_now: false })}>
                <Text style={s.chipTxt}>🕐 Open Now</Text>
                <Ionicons name="close" size={11} color={colors.primary} />
              </TouchableOpacity>
            )}
            {filters.sort && filters.sort !== 'newest' && (
              <TouchableOpacity style={s.chip} onPress={() => applyFilter({ sort: 'newest' })}>
                <Text style={s.chipTxt}>
                  {filters.sort === 'rating' ? '⭐ Top Rated' : '🔥 Popular'}
                </Text>
                <Ionicons name="close" size={11} color={colors.primary} />
              </TouchableOpacity>
            )}
            {filters.min_price !== undefined && (
              <TouchableOpacity style={s.chip} onPress={() => applyFilter({ min_price: undefined, max_price: undefined })}>
                <Text style={s.chipTxt}>
                  💰 {filters.min_price}–{filters.max_price ?? '∞'}
                </Text>
                <Ionicons name="close" size={11} color={colors.primary} />
              </TouchableOpacity>
            )}
          </ScrollView>
        )}
      </View>

      {/* ── Discovery mode ─────────────────────────────────────────────────── */}
      {isDiscovery ? (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.discoveryScroll}>

          {/* Browse by category */}
          <View style={s.discSection}>
            <View style={s.discSectionHeader}>
              <Text style={s.discSectionTitle}>Browse by Category</Text>
            </View>
            <View style={s.catGrid}>
              {CATEGORIES.map(cat => (
                <TouchableOpacity
                  key={cat.id}
                  style={[s.catCard, { width: isWide ? (width - H_PAD - CARD_GAP * 3) / 4 : (width - H_PAD - CARD_GAP) / 2 }]}
                  onPress={() => applyFilter({ category: cat.id })}
                  activeOpacity={0.82}
                >
                  <LinearGradient
                    colors={[cat.color + '22', cat.color + '11']}
                    style={s.catCardGradient}
                  >
                    <Text style={s.catCardEmoji}>{cat.icon}</Text>
                    <Text style={s.catCardName} numberOfLines={1}>{cat.name}</Text>
                  </LinearGradient>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Browse by city */}
          <View style={s.discSection}>
            <View style={s.discSectionHeader}>
              <Text style={s.discSectionTitle}>Browse by City</Text>
              <TouchableOpacity onPress={() => setShowFilters(true)}>
                <Text style={s.discSeeAll}>All cities →</Text>
              </TouchableOpacity>
            </View>
            <View style={s.cityGrid}>
              {DISCOVERY_CITIES.map(city => (
                <TouchableOpacity
                  key={`${city.name}-${city.country}`}
                  style={s.cityCard}
                  onPress={() => applyFilter({ city: city.name })}
                  activeOpacity={0.82}
                >
                  <Text style={s.cityCardFlag}>{city.flag}</Text>
                  <Text style={s.cityCardName} numberOfLines={1}>{city.name}</Text>
                </TouchableOpacity>
              ))}
              {/* "More cities" chip */}
              <TouchableOpacity
                style={[s.cityCard, s.cityCardMore]}
                onPress={() => setShowFilters(true)}
                activeOpacity={0.82}
              >
                <Ionicons name="earth-outline" size={18} color={colors.primary} />
                <Text style={s.cityCardMoreTxt}>More…</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Quick-browse CTAs */}
          <View style={s.discSection}>
            <Text style={s.discSectionTitle}>Quick Browse</Text>
            <View style={[s.ctaRow, isWide && { flexDirection: 'row' }]}>
              <TouchableOpacity
                style={[s.ctaCard, { backgroundColor: colors.primary }]}
                onPress={() => { setActiveTab('shops'); setShowAll(true); loadShops('', {}); }}
                activeOpacity={0.85}
              >
                <Ionicons name="storefront-outline" size={26} color={colors.white} />
                <View>
                  <Text style={s.ctaTitle}>All Shops</Text>
                  <Text style={s.ctaSub}>Discover every listed store</Text>
                </View>
                <Ionicons name="arrow-forward" size={18} color="rgba(255,255,255,0.7)" style={{ marginLeft: 'auto' }} />
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.ctaCard, { backgroundColor: colors.secondary ?? colors.primaryDark }]}
                onPress={() => { setActiveTab('products'); setShowAll(true); loadProducts('', {}); }}
                activeOpacity={0.85}
              >
                <Ionicons name="bag-outline" size={26} color={colors.white} />
                <View>
                  <Text style={s.ctaTitle}>All Products</Text>
                  <Text style={s.ctaSub}>Browse all available items</Text>
                </View>
                <Ionicons name="arrow-forward" size={18} color="rgba(255,255,255,0.7)" style={{ marginLeft: 'auto' }} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={{ height: 80 }} />
        </ScrollView>

      ) : (
        /* ── Results mode ──────────────────────────────────────────────────── */
        <>
          {/* Tabs */}
          <View style={s.tabsWrap}>
            <View style={[s.tabs, { width: width - spacing.xl * 2 }]}>
              {/* Sliding indicator */}
              <Animated.View
                style={[
                  s.tabIndicator,
                  { width: (width - spacing.xl * 2 - 8) / 2, transform: [{ translateX: tabIndicatorX }] },
                ]}
              />
              <TouchableOpacity style={s.tab} onPress={() => switchTab('shops')}>
                <Ionicons
                  name="storefront-outline" size={15}
                  color={activeTab === 'shops' ? colors.primary : colors.textMuted}
                />
                <Text style={[s.tabTxt, activeTab === 'shops' && s.tabTxtActive]}>
                  Shops{!loadingShops ? ` (${shops.length})` : ''}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.tab} onPress={() => switchTab('products')}>
                <Ionicons
                  name="bag-outline" size={15}
                  color={activeTab === 'products' ? colors.primary : colors.textMuted}
                />
                <Text style={[s.tabTxt, activeTab === 'products' && s.tabTxtActive]}>
                  Products{!loadingProds ? ` (${products.length})` : ''}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Results */}
          {activeTab === 'shops' ? (
            loadingShops ? (
              <ScrollView contentContainerStyle={shopCols > 1 ? s.gridContent : s.listContent}
                showsVerticalScrollIndicator={false}>
                {shopCols > 1 ? (
                  <View style={s.twoColWrap}>
                    {Array.from({ length: 6 }).map((_, i) => (
                      <View key={i} style={{ flex: 1 }}><BusinessCardSkeleton /></View>
                    ))}
                  </View>
                ) : (
                  Array.from({ length: 6 }).map((_, i) => <BusinessCardSkeleton key={i} />)
                )}
              </ScrollView>
            ) : (
              <FlatList
                key={`shops-${shopCols}`}
                data={shops}
                keyExtractor={item => item.id}
                numColumns={shopCols}
                renderItem={({ item, index }) => (
                  <View style={shopCols > 1 ? s.halfCell : s.fullCell}>
                    <BusinessCard business={item} index={index} />
                  </View>
                )}
                contentContainerStyle={s.listContent}
                columnWrapperStyle={shopCols > 1 ? s.columnWrapper : undefined}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={<EmptyState query={query} hasFilters={hasFilters} onClear={clearFilters} />}
              />
            )
          ) : loadingProds ? (
            <ScrollView contentContainerStyle={s.gridContent} showsVerticalScrollIndicator={false}>
              <View style={s.productsGrid}>
                {Array.from({ length: 6 }).map((_, i) => (
                  <View key={i} style={{ width: productCardW }}>
                    <ProductCardSkeleton />
                  </View>
                ))}
              </View>
            </ScrollView>
          ) : (
            <FlatList
              key={`products-${productCols}`}
              data={products}
              keyExtractor={item => item.id}
              numColumns={productCols}
              renderItem={({ item, index }) => (
                <View style={{ width: productCardW, padding: CARD_GAP / 2 }}>
                  <ProductCard product={item} index={index} style={{ width: '100%' }} />
                </View>
              )}
              contentContainerStyle={[s.gridContent, { paddingHorizontal: spacing.xl - CARD_GAP / 2 }]}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={<EmptyState query={query} hasFilters={hasFilters} onClear={clearFilters} />}
            />
          )}
        </>
      )}

      {/* Filter Modal */}
      <FilterModal
        visible={showFilters}
        filters={filters}
        onClose={() => setShowFilters(false)}
        onApply={(newFilters) => { setFilters(newFilters); setShowFilters(false); }}
      />
    </SafeAreaView>
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────

function EmptyState({
  query, hasFilters, onClear,
}: {
  query: string; hasFilters: boolean; onClear: () => void;
}) {
  return (
    <View style={es.wrap}>
      <Text style={es.emoji}>🔍</Text>
      <Text style={es.title}>No results found</Text>
      <Text style={es.sub}>
        {query ? `No matches for "${query}"` : 'No businesses match these filters yet.'}
      </Text>
      {hasFilters && (
        <TouchableOpacity style={es.btn} onPress={onClear}>
          <Text style={es.btnTxt}>Clear filters</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

// ─── Filter Modal ─────────────────────────────────────────────────────────────

const SORT_OPTIONS: Array<{ value: NonNullable<SearchFilters['sort']>; label: string; icon: string }> = [
  { value: 'newest',  label: 'Newest First', icon: '🆕' },
  { value: 'rating',  label: 'Top Rated',    icon: '⭐' },
  { value: 'popular', label: 'Most Popular', icon: '🔥' },
];

function FilterModal({
  visible, filters, onClose, onApply,
}: {
  visible: boolean;
  filters: SearchFilters;
  onClose: () => void;
  onApply: (f: SearchFilters) => void;
}) {
  const [local,       setLocal]       = useState<SearchFilters>(filters);
  const [cityQuery,   setCityQuery]   = useState('');
  const [cityResults, setCityResults] = useState<WorldCity[]>(POPULAR_CITIES);
  const [minPrice,    setMinPrice]    = useState(filters.min_price?.toString() ?? '');
  const [maxPrice,    setMaxPrice]    = useState(filters.max_price?.toString() ?? '');
  const cityTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (visible) {
      setLocal(filters);
      setCityQuery('');
      setCityResults(POPULAR_CITIES);
      setMinPrice(filters.min_price?.toString() ?? '');
      setMaxPrice(filters.max_price?.toString() ?? '');
    }
  }, [visible]);

  useEffect(() => {
    if (cityTimer.current) clearTimeout(cityTimer.current);
    cityTimer.current = setTimeout(() => setCityResults(searchCities(cityQuery, 50)), 150);
    return () => { if (cityTimer.current) clearTimeout(cityTimer.current); };
  }, [cityQuery]);

  const selectCity = (city: WorldCity) => {
    const same = local.city?.toLowerCase() === city.name.toLowerCase();
    setLocal(f => ({ ...f, city: same ? undefined : city.name }));
  };

  const handleApply = () => {
    const min = minPrice.trim() ? parseFloat(minPrice) : undefined;
    const max = maxPrice.trim() ? parseFloat(maxPrice) : undefined;
    onApply({ ...local, min_price: min, max_price: max });
  };

  const activeCount = [
    local.category, local.country, local.city, local.delivery_available, local.open_now,
    local.sort && local.sort !== 'newest' ? local.sort : undefined,
    minPrice.trim() ? 'price' : undefined,
  ].filter(Boolean).length;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={fm.root} edges={['top', 'bottom']}>

        <View style={fm.header}>
          <View style={fm.headerLeft}>
            <Text style={fm.title}>Filters</Text>
            {activeCount > 0 && (
              <View style={fm.badge}><Text style={fm.badgeTxt}>{activeCount}</Text></View>
            )}
          </View>
          <TouchableOpacity onPress={onClose} style={fm.closeBtn}>
            <Ionicons name="close" size={22} color={colors.text} />
          </TouchableOpacity>
        </View>

        <ScrollView style={fm.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

          {/* Categories — multi-select. Selecting more than one returns
              products matching ANY selected category. */}
          <View style={fm.section}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={fm.sectionTitle}>Categories</Text>
              {(local.categories?.length ?? 0) > 0 && (
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
                  {local.categories?.length} selected
                </Text>
              )}
            </View>
            <View style={fm.chipGrid}>
              {CATEGORIES.map(cat => {
                const selected = (local.categories ?? []).includes(cat.id);
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[fm.catChip, selected && { borderColor: cat.color, backgroundColor: cat.color + '15' }]}
                    onPress={() => setLocal(f => {
                      const list = f.categories ?? [];
                      const next = list.includes(cat.id)
                        ? list.filter(x => x !== cat.id)
                        : [...list, cat.id];
                      // Keep legacy `category` in sync with the first selection
                      // for any old code that still reads it.
                      return { ...f, categories: next, category: next[0] };
                    })}
                  >
                    <Text style={fm.catIcon}>{cat.icon}</Text>
                    <Text style={[fm.catName, selected && { color: cat.color, fontWeight: '700' }]}>
                      {cat.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Country */}
          <View style={fm.section}>
            <Text style={fm.sectionTitle}>Country</Text>
            <View style={fm.countryList}>
              {COUNTRIES.map(c => (
                <TouchableOpacity
                  key={c.code}
                  style={[fm.countryRow, local.country === c.code && fm.countryRowActive]}
                  onPress={() => setLocal(f => ({ ...f, country: f.country === c.code ? undefined : c.code }))}
                >
                  <Text style={fm.countryFlag}>{c.flag}</Text>
                  <Text style={[fm.countryName, local.country === c.code && fm.countryNameActive]}>
                    {c.name}
                  </Text>
                  {local.country === c.code && (
                    <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
                  )}
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* City */}
          <View style={fm.section}>
            <View style={fm.cityTitleRow}>
              <Text style={fm.sectionTitle}>City</Text>
              {local.city && (
                <TouchableOpacity
                  style={fm.cityClear}
                  onPress={() => { setLocal(f => ({ ...f, city: undefined })); setCityQuery(''); }}
                >
                  <Ionicons name="close-circle" size={15} color={colors.error} />
                  <Text style={fm.cityClearTxt}>Clear</Text>
                </TouchableOpacity>
              )}
            </View>

            {local.city && (
              <View style={fm.selectedCity}>
                <Text style={{ fontSize: 16 }}>📍</Text>
                <Text style={fm.selectedCityName}>{local.city}</Text>
                <TouchableOpacity
                  onPress={() => { setLocal(f => ({ ...f, city: undefined })); setCityQuery(''); }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close-circle" size={18} color={colors.primary} />
                </TouchableOpacity>
              </View>
            )}

            <View style={fm.citySearch}>
              <Ionicons name="search-outline" size={16} color={colors.textMuted} />
              <TextInput
                style={fm.cityInput}
                placeholder="Search any city in the world…"
                placeholderTextColor={colors.textMuted}
                value={cityQuery}
                onChangeText={setCityQuery}
                autoCapitalize="words"
                returnKeyType="search"
              />
              {cityQuery.length > 0 && (
                <TouchableOpacity onPress={() => setCityQuery('')}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Ionicons name="close-circle" size={16} color={colors.textMuted} />
                </TouchableOpacity>
              )}
            </View>

            <Text style={fm.cityLabel}>
              {cityQuery.trim() ? `Results for "${cityQuery}"` : '⭐ Popular cities'}
            </Text>

            {cityResults.length === 0 ? (
              <View style={fm.noCityWrap}>
                <Text style={fm.noCityTxt}>No city found for "{cityQuery}"</Text>
                <TouchableOpacity
                  style={fm.useTypedBtn}
                  onPress={() => { setLocal(f => ({ ...f, city: cityQuery.trim() })); setCityQuery(''); }}
                >
                  <Ionicons name="location-outline" size={14} color={colors.primary} />
                  <Text style={fm.useTypedTxt}>Use "{cityQuery.trim()}"</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={fm.cityChips}>
                {cityResults.map((city, idx) => {
                  const active = local.city?.toLowerCase() === city.name.toLowerCase();
                  return (
                    <TouchableOpacity
                      key={`${city.name}-${city.country}-${idx}`}
                      style={[fm.cityChip, active && fm.cityChipActive]}
                      onPress={() => selectCity(city)}
                      activeOpacity={0.75}
                    >
                      <Text style={fm.cityChipFlag}>{city.flag}</Text>
                      <Text style={[fm.cityChipName, active && fm.cityChipNameActive]} numberOfLines={1}>
                        {city.name}
                      </Text>
                      {active && <Ionicons name="checkmark-circle" size={11} color={colors.primary} />}
                    </TouchableOpacity>
                  );
                })}
                {cityQuery.trim() &&
                  !cityResults.some(c => c.name.toLowerCase() === cityQuery.trim().toLowerCase()) && (
                    <TouchableOpacity
                      style={[fm.cityChip, fm.cityChipDashed]}
                      onPress={() => { setLocal(f => ({ ...f, city: cityQuery.trim() })); setCityQuery(''); }}
                      activeOpacity={0.75}
                    >
                      <Ionicons name="add-circle-outline" size={13} color={colors.primary} />
                      <Text style={fm.cityChipNameActive} numberOfLines={1}>
                        Use "{cityQuery.trim()}"
                      </Text>
                    </TouchableOpacity>
                  )}
              </View>
            )}
          </View>

          {/* Sort */}
          <View style={fm.section}>
            <Text style={fm.sectionTitle}>Sort By</Text>
            <View style={fm.sortRow}>
              {SORT_OPTIONS.map(opt => (
                <TouchableOpacity
                  key={opt.value}
                  style={[fm.sortChip, local.sort === opt.value && fm.sortChipActive]}
                  onPress={() => setLocal(f => ({ ...f, sort: opt.value }))}
                >
                  <Text style={fm.sortChipIcon}>{opt.icon}</Text>
                  <Text style={[fm.sortChipLabel, local.sort === opt.value && fm.sortChipLabelActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Options: Open Now + Delivery */}
          <View style={fm.section}>
            <Text style={fm.sectionTitle}>Options</Text>
            <View style={fm.toggle}>
              <View style={fm.toggleLeft}>
                <View style={[fm.toggleIcon, local.open_now && { backgroundColor: colors.primaryLight }]}>
                  <Ionicons name="time-outline" size={18}
                    color={local.open_now ? colors.primary : colors.textMuted} />
                </View>
                <View>
                  <Text style={fm.toggleLabel}>Open Now</Text>
                  <Text style={fm.toggleSub}>Only show currently open businesses</Text>
                </View>
              </View>
              <Switch
                value={!!local.open_now}
                onValueChange={v => setLocal(f => ({ ...f, open_now: v }))}
                trackColor={{ false: colors.border, true: colors.primary + '80' }}
                thumbColor={local.open_now ? colors.primary : colors.textMuted}
              />
            </View>
            <View style={fm.toggle}>
              <View style={fm.toggleLeft}>
                <View style={[fm.toggleIcon, local.delivery_available && { backgroundColor: colors.primaryLight }]}>
                  <Ionicons name="bicycle-outline" size={18}
                    color={local.delivery_available ? colors.primary : colors.textMuted} />
                </View>
                <View>
                  <Text style={fm.toggleLabel}>Delivery Available</Text>
                  <Text style={fm.toggleSub}>Only show businesses that deliver</Text>
                </View>
              </View>
              <Switch
                value={!!local.delivery_available}
                onValueChange={v => setLocal(f => ({ ...f, delivery_available: v }))}
                trackColor={{ false: colors.border, true: colors.primary + '80' }}
                thumbColor={local.delivery_available ? colors.primary : colors.textMuted}
              />
            </View>
          </View>

          {/* Price Range (for products) */}
          <View style={fm.section}>
            <Text style={fm.sectionTitle}>Price Range</Text>
            <Text style={fm.priceSub}>Filter products by price (applies to Products tab)</Text>
            <View style={fm.priceRow}>
              <View style={fm.priceInput}>
                <Text style={fm.priceLabel}>Min</Text>
                <TextInput
                  style={fm.priceField}
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  value={minPrice}
                  onChangeText={setMinPrice}
                  maxLength={6}
                />
              </View>
              <View style={fm.priceSep}><Text style={fm.priceSepTxt}>–</Text></View>
              <View style={fm.priceInput}>
                <Text style={fm.priceLabel}>Max</Text>
                <TextInput
                  style={fm.priceField}
                  placeholder="Any"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  value={maxPrice}
                  onChangeText={setMaxPrice}
                  maxLength={6}
                />
              </View>
            </View>
          </View>

          <View style={{ height: 20 }} />
        </ScrollView>

        <View style={fm.footer}>
          <TouchableOpacity
            style={fm.resetBtn}
            onPress={() => { setLocal({ sort: 'newest' }); setCityQuery(''); setMinPrice(''); setMaxPrice(''); }}
          >
            <Text style={fm.resetTxt}>Reset All</Text>
          </TouchableOpacity>
          <TouchableOpacity style={fm.applyBtn} onPress={handleApply}>
            <Text style={fm.applyTxt}>
              {activeCount > 0 ? `Apply (${activeCount})` : 'Apply'}
            </Text>
          </TouchableOpacity>
        </View>

      </SafeAreaView>
    </Modal>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },

  // Header
  header: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { ...typography.h2, color: colors.text },
  clearAllBtn: { paddingHorizontal: spacing.md, paddingVertical: 4 },
  clearAllTxt: { fontSize: 13, fontWeight: '600', color: colors.error },
  searchRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  searchBarWrap: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1.5, borderColor: colors.border,
    paddingHorizontal: spacing.md, paddingVertical: Platform.OS === 'ios' ? 11 : 8,
  },
  searchIcon: {},
  searchInput: { flex: 1, fontSize: 15, color: colors.text },
  filterBtn: {
    width: 44, height: 44, borderRadius: borderRadius.lg,
    backgroundColor: colors.primaryLight, borderWidth: 1.5, borderColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  filterBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterDot: {
    position: 'absolute', top: -4, right: -4,
    width: 18, height: 18, borderRadius: 9,
    backgroundColor: colors.error, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: colors.white,
  },
  filterDotTxt: { fontSize: 10, fontWeight: '800', color: colors.white },

  // Active filter chips
  chips: { flexDirection: 'row', gap: spacing.sm, paddingBottom: spacing.xs },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.md, paddingVertical: 5,
    borderRadius: borderRadius.full,
    borderWidth: 1, borderColor: colors.primary,
  },
  chipTxt: { fontSize: 12, fontWeight: '600', color: colors.primary },

  // Tabs
  tabsWrap: { paddingHorizontal: spacing.xl, paddingVertical: spacing.md },
  tabs: {
    flexDirection: 'row', backgroundColor: colors.surface,
    borderRadius: borderRadius.lg, padding: 4, position: 'relative',
  },
  tabIndicator: {
    position: 'absolute', top: 4, bottom: 4, left: 4,
    backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.md,
    ...shadows.sm,
  },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 9, zIndex: 1 },
  tabTxt: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  tabTxtActive: { color: colors.primary },

  // List / grid content
  listContent: { paddingHorizontal: spacing.xl, paddingTop: spacing.xs, paddingBottom: 100, gap: spacing.md },
  gridContent: { paddingTop: spacing.xs, paddingBottom: 100 },
  fullCell: { flex: 1 },
  halfCell: { flex: 1, marginHorizontal: spacing.xs },
  columnWrapper: { gap: spacing.md },
  productsGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: spacing.xl, gap: spacing.md },
  twoColWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },

  // ── Discovery mode ────────────────────────────────────────────────────────
  discoveryScroll: { paddingBottom: 80 },
  discSection: { paddingHorizontal: spacing.xl, paddingTop: spacing.xl, gap: spacing.md },
  discSectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  discSectionTitle: { ...typography.h3, color: colors.text },
  discSeeAll: { fontSize: 13, fontWeight: '700', color: colors.primary },

  // Category grid
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  catCard: {
    borderRadius: borderRadius.xl, overflow: 'hidden',
    borderWidth: 1, borderColor: colors.border,
  },
  catCardGradient: {
    padding: spacing.lg, gap: 6, alignItems: 'center', justifyContent: 'center',
    minHeight: 80,
  },
  catCardEmoji: { fontSize: 26 },
  catCardName: { fontSize: 12, fontWeight: '700', color: colors.text, textAlign: 'center' },

  // City grid
  cityGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cityCard: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.full,
    paddingHorizontal: spacing.md, paddingVertical: 8,
    borderWidth: 1.5, borderColor: colors.border,
    ...shadows.sm,
  },
  cityCardFlag: { fontSize: 16 },
  cityCardName: { fontSize: 13, fontWeight: '600', color: colors.text },
  cityCardMore: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  cityCardMoreTxt: { fontSize: 13, fontWeight: '700', color: colors.primary },

  // Quick browse CTAs
  ctaRow: { gap: spacing.md },
  ctaCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.lg,
    padding: spacing.xl, borderRadius: borderRadius.xl,
    flex: 1,
  },
  ctaTitle: { fontSize: 15, fontWeight: '800', color: colors.white },
  ctaSub: { fontSize: 12, color: 'rgba(255,255,255,0.8)' },
});

const es = StyleSheet.create({
  wrap: { alignItems: 'center', paddingTop: 80, paddingHorizontal: spacing.xxl, gap: spacing.md },
  emoji: { fontSize: 52 },
  title: { ...typography.h3, color: colors.text },
  sub: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  btn: {
    backgroundColor: colors.primaryLight, paddingHorizontal: spacing.xl, paddingVertical: 10,
    borderRadius: borderRadius.full, borderWidth: 1.5, borderColor: colors.primary, marginTop: spacing.sm,
  },
  btnTxt: { fontSize: 14, fontWeight: '700', color: colors.primary },
});

const fm = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.xl, paddingVertical: spacing.lg,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.h3, color: colors.text },
  badge: {
    backgroundColor: colors.primary, width: 22, height: 22, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center',
  },
  badgeTxt: { fontSize: 12, fontWeight: '800', color: colors.white },
  closeBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
  },
  scroll: { flex: 1 },
  section: {
    paddingHorizontal: spacing.xl, paddingTop: spacing.xl, paddingBottom: spacing.lg,
    borderBottomWidth: 1, borderBottomColor: colors.borderLight,
  },
  sectionTitle: { ...typography.h4, color: colors.text, marginBottom: spacing.lg },

  // Category chips
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  catChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: spacing.md, paddingVertical: 8,
    borderRadius: borderRadius.full, backgroundColor: colors.surface,
    borderWidth: 1.5, borderColor: colors.border,
  },
  catIcon: { fontSize: 14 },
  catName: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },

  // Country
  countryList: { gap: spacing.sm },
  countryRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingHorizontal: spacing.lg, paddingVertical: 13,
    borderRadius: borderRadius.lg, backgroundColor: colors.surface,
    borderWidth: 1.5, borderColor: colors.border,
  },
  countryRowActive: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  countryFlag: { fontSize: 22 },
  countryName: { flex: 1, fontSize: 14, fontWeight: '500', color: colors.text },
  countryNameActive: { color: colors.primary, fontWeight: '700' },

  // City
  cityTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg },
  cityClear: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cityClearTxt: { fontSize: 13, fontWeight: '600', color: colors.error },
  selectedCity: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.primaryLight, borderWidth: 1.5, borderColor: colors.primary,
    paddingHorizontal: spacing.md, paddingVertical: 8,
    borderRadius: borderRadius.full, alignSelf: 'flex-start', marginBottom: spacing.md,
  },
  selectedCityName: { fontSize: 14, fontWeight: '700', color: colors.primary },
  citySearch: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border,
    borderRadius: borderRadius.lg, paddingHorizontal: spacing.md, paddingVertical: 11,
    marginBottom: spacing.md,
  },
  cityInput: { flex: 1, fontSize: 14, color: colors.text },
  cityLabel: { fontSize: 12, fontWeight: '600', color: colors.textMuted, marginBottom: spacing.sm },
  cityChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cityChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: spacing.md, paddingVertical: 7,
    borderRadius: borderRadius.full, borderWidth: 1.5, borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cityChipActive: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  cityChipDashed: { borderColor: colors.primary, borderStyle: 'dashed' },
  cityChipFlag: { fontSize: 13 },
  cityChipName: { fontSize: 12, fontWeight: '500', color: colors.textSecondary, maxWidth: 100 },
  cityChipNameActive: { color: colors.primary, fontWeight: '700' },
  noCityWrap: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.lg },
  noCityTxt: { fontSize: 13, color: colors.textMuted },
  useTypedBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.primaryLight, paddingHorizontal: spacing.lg, paddingVertical: 8,
    borderRadius: borderRadius.full, borderWidth: 1, borderColor: colors.primary,
  },
  useTypedTxt: { fontSize: 13, fontWeight: '700', color: colors.primary },

  // Delivery toggle
  toggle: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.surface, borderRadius: borderRadius.xl, padding: spacing.lg,
  },
  toggleLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1 },
  toggleIcon: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.border,
  },
  toggleLabel: { fontSize: 14, fontWeight: '600', color: colors.text },
  toggleSub: { fontSize: 12, color: colors.textMuted },

  // Sort
  sortRow: { flexDirection: 'row', gap: spacing.sm },
  sortChip: {
    flex: 1, flexDirection: 'column', alignItems: 'center', gap: 4,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.lg, borderWidth: 1.5, borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  sortChipActive: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  sortChipIcon: { fontSize: 18 },
  sortChipLabel: { fontSize: 11, fontWeight: '600', color: colors.textSecondary, textAlign: 'center' },
  sortChipLabelActive: { color: colors.primary },

  // Price range
  priceSub: { fontSize: 12, color: colors.textMuted, marginTop: -spacing.sm, marginBottom: spacing.md },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  priceInput: {
    flex: 1, gap: 6,
  },
  priceLabel: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  priceField: {
    borderWidth: 1.5, borderColor: colors.border, borderRadius: borderRadius.lg,
    paddingHorizontal: spacing.md, paddingVertical: 11,
    fontSize: 15, fontWeight: '600', color: colors.text, backgroundColor: colors.surface,
  },
  priceSep: { alignItems: 'center', marginTop: 20 },
  priceSepTxt: { fontSize: 16, color: colors.textMuted, fontWeight: '600' },

  // Footer
  footer: {
    flexDirection: 'row', gap: spacing.md,
    paddingHorizontal: spacing.xl, paddingVertical: spacing.xl,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
  resetBtn: {
    flex: 1, paddingVertical: 14, borderRadius: borderRadius.lg,
    alignItems: 'center', borderWidth: 1.5, borderColor: colors.border,
  },
  resetTxt: { fontSize: 15, fontWeight: '600', color: colors.textSecondary },
  applyBtn: {
    flex: 2, paddingVertical: 14, borderRadius: borderRadius.lg,
    alignItems: 'center', backgroundColor: colors.primary,
  },
  applyTxt: { fontSize: 15, fontWeight: '700', color: colors.white },
});
