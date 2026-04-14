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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { CATEGORIES, COUNTRIES } from '../../src/constants/categories';
import { SearchBar } from '../../src/components/SearchBar';
import { BusinessCardSkeleton, ProductCardSkeleton } from '../../src/components/Skeleton';
import { BusinessCard } from '../../src/components/BusinessCard';
import { ProductCard } from '../../src/components/ProductCard';
import { getBusinesses, getProducts } from '../../src/services/api';
import type { Business, Product, SearchFilters } from '../../src/types';

type Tab = 'shops' | 'products';

export default function SearchScreen() {
  const params = useLocalSearchParams<{ category?: string; city?: string }>();
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<Tab>('shops');
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<SearchFilters>({
    category: params.category,
    city: params.city,
  });

  const [shops, setShops] = useState<Business[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingShops, setLoadingShops] = useState(true);
  const [loadingProducts, setLoadingProducts] = useState(true);

  // Debounce query changes
  const queryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadShops = useCallback(async (q: string, f: SearchFilters) => {
    setLoadingShops(true);
    const { data } = await getBusinesses({ ...f, query: q || undefined });
    setShops(data);
    setLoadingShops(false);
  }, []);

  const loadProducts = useCallback(async (q: string, f: SearchFilters) => {
    setLoadingProducts(true);
    const { data } = await getProducts({ ...f, query: q || undefined });
    setProducts(data);
    setLoadingProducts(false);
  }, []);

  // Load both on mount and when filters/query change
  useEffect(() => {
    if (queryTimer.current) clearTimeout(queryTimer.current);
    queryTimer.current = setTimeout(() => {
      loadShops(query, filters);
      loadProducts(query, filters);
    }, 300);
    return () => { if (queryTimer.current) clearTimeout(queryTimer.current); };
  }, [query, filters, loadShops, loadProducts]);

  const activeCategory = CATEGORIES.find(c => c.id === filters.category);
  const hasFilters = !!(filters.category || filters.country || filters.city || filters.delivery_available);

  const clearFilters = () => setFilters({});

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Explore</Text>
        <SearchBar
          value={query}
          onChangeText={setQuery}
          onFilterPress={() => setShowFilters(true)}
          autoFocus={false}
          style={styles.searchBar}
        />
      </View>

      {/* Active filter chips */}
      {hasFilters && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterChips}
        >
          {filters.category && (
            <TouchableOpacity
              style={styles.chip}
              onPress={() => setFilters(f => ({ ...f, category: undefined }))}
            >
              <Text style={styles.chipText}>{activeCategory?.icon} {activeCategory?.name}</Text>
              <Ionicons name="close" size={12} color={colors.primary} />
            </TouchableOpacity>
          )}
          {filters.country && (
            <TouchableOpacity
              style={styles.chip}
              onPress={() => setFilters(f => ({ ...f, country: undefined }))}
            >
              <Text style={styles.chipText}>{COUNTRIES.find(c => c.code === filters.country)?.name}</Text>
              <Ionicons name="close" size={12} color={colors.primary} />
            </TouchableOpacity>
          )}
          {filters.city && (
            <TouchableOpacity
              style={styles.chip}
              onPress={() => setFilters(f => ({ ...f, city: undefined }))}
            >
              <Text style={styles.chipText}>📍 {filters.city}</Text>
              <Ionicons name="close" size={12} color={colors.primary} />
            </TouchableOpacity>
          )}
          {filters.delivery_available && (
            <TouchableOpacity
              style={styles.chip}
              onPress={() => setFilters(f => ({ ...f, delivery_available: false }))}
            >
              <Text style={styles.chipText}>🚴 Delivery</Text>
              <Ionicons name="close" size={12} color={colors.primary} />
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.clearChip} onPress={clearFilters}>
            <Text style={styles.clearChipText}>Clear all</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* Tabs */}
      <View style={styles.tabs}>
        {(['shops', 'products'] as Tab[]).map(tab => (
          <TouchableOpacity
            key={tab}
            style={[styles.tab, activeTab === tab && styles.activeTab]}
            onPress={() => setActiveTab(tab)}
          >
            <Text style={[styles.tabText, activeTab === tab && styles.activeTabText]}>
              {tab === 'shops' ? `Shops (${shops.length})` : `Products (${products.length})`}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Results */}
      {activeTab === 'shops' ? (
        loadingShops ? (
          <ScrollView contentContainerStyle={[styles.listContent, { gap: 10 }]} showsVerticalScrollIndicator={false}>
            {Array.from({ length: 6 }).map((_, i) => <BusinessCardSkeleton key={i} />)}
          </ScrollView>
        ) : (
          <FlatList
            key="shops"
            data={shops}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
              <BusinessCard business={item} style={styles.businessCard} />
            )}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={<EmptyState query={query} />}
          />
        )
      ) : loadingProducts ? (
        <ScrollView contentContainerStyle={[styles.gridContent, { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }]} showsVerticalScrollIndicator={false}>
          {Array.from({ length: 6 }).map((_, i) => <ProductCardSkeleton key={i} />)}
        </ScrollView>
      ) : (
        <FlatList
          key="products"
          data={products}
          keyExtractor={item => item.id}
          numColumns={2}
          renderItem={({ item }) => (
            <ProductCard product={item} style={styles.productCard} />
          )}
          contentContainerStyle={styles.gridContent}
          columnWrapperStyle={styles.gridRow}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={<EmptyState query={query} />}
        />
      )}

      {/* Filter Modal */}
      <FilterModal
        visible={showFilters}
        filters={filters}
        onClose={() => setShowFilters(false)}
        onApply={(newFilters) => {
          setFilters(newFilters);
          setShowFilters(false);
        }}
      />
    </SafeAreaView>
  );
}

function EmptyState({ query }: { query: string }) {
  return (
    <View style={emptyStyles.container}>
      <Text style={emptyStyles.emoji}>🔍</Text>
      <Text style={emptyStyles.title}>No results found</Text>
      <Text style={emptyStyles.subtitle}>
        {query ? `No matches for "${query}"` : 'Try adjusting your filters'}
      </Text>
    </View>
  );
}

function FilterModal({
  visible,
  filters,
  onClose,
  onApply,
}: {
  visible: boolean;
  filters: SearchFilters;
  onClose: () => void;
  onApply: (f: SearchFilters) => void;
}) {
  const [local, setLocal] = useState<SearchFilters>(filters);

  // Re-sync local state whenever the modal opens with updated external filters
  useEffect(() => {
    if (visible) setLocal(filters);
  }, [visible]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={filterStyles.root} edges={['top', 'bottom']}>
        <View style={filterStyles.header}>
          <Text style={filterStyles.title}>Filters</Text>
          <TouchableOpacity onPress={onClose} style={filterStyles.closeBtn}>
            <Ionicons name="close" size={22} color={colors.text} />
          </TouchableOpacity>
        </View>

        <ScrollView style={filterStyles.scroll} showsVerticalScrollIndicator={false}>
          {/* Category */}
          <View style={filterStyles.section}>
            <Text style={filterStyles.sectionTitle}>Category</Text>
            <View style={filterStyles.grid}>
              {CATEGORIES.map(cat => (
                <TouchableOpacity
                  key={cat.id}
                  style={[filterStyles.catBtn, local.category === cat.id && filterStyles.catBtnActive]}
                  onPress={() => setLocal(f => ({ ...f, category: f.category === cat.id ? undefined : cat.id }))}
                >
                  <Text style={filterStyles.catIcon}>{cat.icon}</Text>
                  <Text style={[filterStyles.catName, local.category === cat.id && filterStyles.catNameActive]}>
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Country */}
          <View style={filterStyles.section}>
            <Text style={filterStyles.sectionTitle}>Country</Text>
            <View style={filterStyles.countryList}>
              {COUNTRIES.map(c => (
                <TouchableOpacity
                  key={c.code}
                  style={[filterStyles.countryBtn, local.country === c.code && filterStyles.countryBtnActive]}
                  onPress={() => setLocal(f => ({ ...f, country: f.country === c.code ? undefined : c.code }))}
                >
                  <Text style={filterStyles.countryFlag}>{c.flag}</Text>
                  <Text style={[filterStyles.countryName, local.country === c.code && filterStyles.countryNameActive]}>
                    {c.name}
                  </Text>
                  {local.country === c.code && (
                    <Ionicons name="checkmark-circle" size={16} color={colors.primary} />
                  )}
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Options */}
          <View style={filterStyles.section}>
            <Text style={filterStyles.sectionTitle}>Options</Text>
            <View style={filterStyles.toggle}>
              <View style={filterStyles.toggleLabel}>
                <Ionicons name="bicycle-outline" size={18} color={colors.textSecondary} />
                <Text style={filterStyles.toggleText}>Delivery Available</Text>
              </View>
              <Switch
                value={!!local.delivery_available}
                onValueChange={v => setLocal(f => ({ ...f, delivery_available: v }))}
                trackColor={{ false: colors.border, true: colors.primaryLight }}
                thumbColor={local.delivery_available ? colors.primary : colors.textMuted}
              />
            </View>
          </View>
        </ScrollView>

        <View style={filterStyles.footer}>
          <TouchableOpacity style={filterStyles.resetBtn} onPress={() => setLocal({})}>
            <Text style={filterStyles.resetText}>Reset</Text>
          </TouchableOpacity>
          <TouchableOpacity style={filterStyles.applyBtn} onPress={() => onApply(local)}>
            <Text style={filterStyles.applyText}>Apply Filters</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.md, gap: spacing.md },
  headerTitle: { ...typography.h2, color: colors.text },
  searchBar: {},
  filterChips: { paddingHorizontal: spacing.xl, paddingBottom: spacing.md, gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  chipText: { fontSize: 12, fontWeight: '600', color: colors.primary },
  clearChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: colors.border,
  },
  clearChipText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: spacing.xl,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: 4,
    marginBottom: spacing.lg,
  },
  tab: { flex: 1, paddingVertical: 8, borderRadius: borderRadius.md, alignItems: 'center' },
  activeTab: { backgroundColor: colors.surfaceElevated, ...shadows.sm },
  tabText: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  activeTabText: { color: colors.primary },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 60 },
  listContent: { paddingHorizontal: spacing.xl, gap: spacing.md, paddingBottom: 100 },
  businessCard: {},
  gridContent: { paddingHorizontal: spacing.xl, paddingBottom: 100 },
  gridRow: { gap: spacing.md, marginBottom: spacing.md },
  productCard: { flex: 1 },
});

const emptyStyles = StyleSheet.create({
  container: { alignItems: 'center', paddingTop: 80, gap: spacing.md },
  emoji: { fontSize: 48 },
  title: { ...typography.h3, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
});

const filterStyles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { ...typography.h3, color: colors.text },
  closeBtn: { padding: spacing.xs },
  scroll: { flex: 1 },
  section: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  sectionTitle: { ...typography.h4, color: colors.text, marginBottom: spacing.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  catBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: borderRadius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  catBtnActive: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  catIcon: { fontSize: 14 },
  catName: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  catNameActive: { color: colors.primary },
  countryList: { gap: spacing.sm },
  countryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  countryBtnActive: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  countryFlag: { fontSize: 20 },
  countryName: { flex: 1, fontSize: 14, fontWeight: '500', color: colors.text },
  countryNameActive: { color: colors.primary, fontWeight: '600' },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
  },
  toggleLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  toggleText: { fontSize: 14, fontWeight: '500', color: colors.text },
  footer: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  resetBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  resetText: { fontSize: 15, fontWeight: '600', color: colors.textSecondary },
  applyBtn: {
    flex: 2,
    paddingVertical: 14,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    backgroundColor: colors.primary,
  },
  applyText: { fontSize: 15, fontWeight: '700', color: colors.white },
});
