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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { CATEGORIES } from '../../src/constants/categories';
import { BusinessCard } from '../../src/components/BusinessCard';
import { ProductCard } from '../../src/components/ProductCard';
import { HomeSkeleton } from '../../src/components/Skeleton';
import { useAuth } from '../../src/contexts/AuthContext';
import {
  getFeaturedBusinesses,
  getNewBusinesses,
  getProducts,
  getCities,
} from '../../src/services/api';
import type { Business, Product } from '../../src/types';

export default function HomeScreen() {
  const { profile, isDemoMode } = useAuth();
  const [featured, setFeatured] = useState<Business[]>([]);
  const [newest, setNewest] = useState<Business[]>([]);
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);
  const [cities, setCities] = useState<{ city: string; country: string; flag: string; count: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCat, setActiveCat] = useState('all');

  const contentOpacity = useRef(new Animated.Value(0)).current;
  const headerTranslate = useRef(new Animated.Value(-8)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(contentOpacity, { toValue: 1, duration: 350, useNativeDriver: true }),
      Animated.spring(headerTranslate, { toValue: 0, useNativeDriver: true, tension: 60, friction: 9 }),
    ]).start();

    let mounted = true;
    Promise.all([getFeaturedBusinesses(), getNewBusinesses(6), getProducts(), getCities()])
      .then(([featuredRes, newestRes, productsRes, citiesRes]) => {
        if (!mounted) return;
        setFeatured(featuredRes.data);
        setNewest(newestRes.data);
        setFeaturedProducts(productsRes.data.slice(0, 8));
        setCities(citiesRes.data);
        setLoading(false);
      });
    return () => { mounted = false; };
  }, []);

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

            {/* ── Featured Products ─────────────────────────────────────── */}
            {featuredProducts.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Prices of the day</Text>
                  <TouchableOpacity onPress={() => router.push('/(tabs)/search')}>
                    <Text style={styles.seeAll}>View all</Text>
                  </TouchableOpacity>
                </View>
                <FlatList
                  data={featuredProducts}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.productRow}
                  keyExtractor={item => item.id}
                  renderItem={({ item, index }) => (
                    <ProductCard product={item} index={index} style={styles.productCardFixed} />
                  )}
                />
              </View>
            )}

            {/* ── Featured Shops ────────────────────────────────────────── */}
            {featured.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Popular shops</Text>
                  <TouchableOpacity onPress={() => router.push('/(tabs)/search')}>
                    <Text style={styles.seeAll}>View all</Text>
                  </TouchableOpacity>
                </View>
                <FlatList
                  data={featured}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.productRow}
                  keyExtractor={item => item.id}
                  renderItem={({ item, index }) => (
                    <BusinessCard business={item} variant="featured" index={index} style={styles.featuredCardFixed} />
                  )}
                />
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

            {/* ── New Businesses ────────────────────────────────────────── */}
            {newest.length > 0 && (
              <View style={[styles.section, { marginBottom: spacing.xxxl }]}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>New shops</Text>
                  <TouchableOpacity onPress={() => router.push('/(tabs)/search')}>
                    <Text style={styles.seeAll}>View all</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.shopList}>
                  {newest.map((biz, i) => (
                    <BusinessCard key={biz.id} business={biz} index={i} />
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

  // Sections
  section: { marginBottom: spacing.xxl },
  sectionHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.xl, marginBottom: spacing.lg,
  },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  seeAll: { fontSize: 13, fontWeight: '600', color: colors.primary },

  // Products
  productRow: { paddingHorizontal: spacing.xl, gap: spacing.md },
  productCardFixed: { width: 160 },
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
