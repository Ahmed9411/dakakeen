import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  TextInput,
  Alert,
  ActivityIndicator,
  useWindowDimensions,
  Platform,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { CATEGORIES } from '../../src/constants/categories';
import { updateProductStock, deleteProduct } from '../../src/services/api';
import type { Product } from '../../src/types';

// ─── Constants ────────────────────────────────────────────────────────────────

const CURRENCIES: Record<string, string> = { EUR: '€', GBP: '£', USD: '$', CAD: 'CA$' };

const STOCK_META: Record<string, { label: string; color: string; bg: string; icon: string }> = {
  in_stock:     { label: 'In Stock', color: colors.success, bg: colors.successLight,  icon: 'checkmark-circle-outline' },
  limited:      { label: 'Limited',  color: colors.warning, bg: colors.warningLight,  icon: 'alert-circle-outline'     },
  out_of_stock: { label: 'Sold Out', color: colors.error,   bg: colors.errorLight,    icon: 'close-circle-outline'     },
};
const STOCK_CYCLE: Array<'in_stock' | 'limited' | 'out_of_stock'> =
  ['in_stock', 'limited', 'out_of_stock'];

type StockFilter = 'all' | 'in_stock' | 'limited' | 'out_of_stock' | 'pending';
type SortKey     = 'newest' | 'oldest' | 'name_az' | 'name_za' | 'price_asc' | 'price_desc';
type ViewMode    = 'list' | 'grid';

const SORT_OPTIONS: Array<{ key: SortKey; label: string }> = [
  { key: 'newest',     label: 'Newest first'  },
  { key: 'oldest',     label: 'Oldest first'  },
  { key: 'name_az',    label: 'Name A → Z'    },
  { key: 'name_za',    label: 'Name Z → A'    },
  { key: 'price_asc',  label: 'Price ↑'       },
  { key: 'price_desc', label: 'Price ↓'       },
];

const STOCK_TABS: Array<{ key: StockFilter; label: string; color?: string }> = [
  { key: 'all',          label: 'All'       },
  { key: 'in_stock',     label: 'In Stock', color: colors.success },
  { key: 'limited',      label: 'Limited',  color: colors.warning },
  { key: 'out_of_stock', label: 'Sold Out', color: colors.error   },
  { key: 'pending',      label: 'Pending',  color: colors.textMuted },
];

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function ProductsManagerScreen() {
  const { width } = useWindowDimensions();
  const params    = useLocalSearchParams<{ products: string; businessId: string; limit: string }>();

  // Parse products passed from dashboard
  const initial: Product[] = useMemo(() => {
    try { return JSON.parse(params.products ?? '[]'); }
    catch { return []; }
  }, []);

  const businessId   = params.businessId ?? '';
  const productLimit = parseInt(params.limit ?? '200');

  const [products,   setProducts]   = useState<Product[]>(initial);
  const [query,      setQuery]      = useState('');
  const [stockTab,   setStockTab]   = useState<StockFilter>('all');
  const [sortKey,    setSortKey]    = useState<SortKey>('newest');
  const [viewMode,   setViewMode]   = useState<ViewMode>('list');
  const [sortOpen,   setSortOpen]   = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selected,   setSelected]   = useState<Set<string>>(new Set());

  // Responsive grid
  const isWide      = width >= 640;
  const gridCols    = isWide ? 3 : 2;
  const HPAD        = spacing.xl * 2;
  const GAP         = spacing.md;
  const gridCellW   = (width - HPAD - GAP * (gridCols - 1)) / gridCols;

  // Sort animation for dropdown
  const sortAnim = useRef(new Animated.Value(0)).current;
  const toggleSort = () => {
    const open = !sortOpen;
    setSortOpen(open);
    Animated.spring(sortAnim, { toValue: open ? 1 : 0, useNativeDriver: true, tension: 120, friction: 10 }).start();
  };

  // ── Derived list ────────────────────────────────────────────────────────────
  const visible = useMemo(() => {
    let list = [...products];

    // Stock filter
    if (stockTab !== 'all') {
      if (stockTab === 'pending') {
        list = list.filter(p => !p.is_approved);
      } else {
        list = list.filter(p => p.stock_status === stockTab);
      }
    }

    // Search
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(p =>
        p.name.toLowerCase().includes(q) ||
        (p.description ?? '').toLowerCase().includes(q) ||
        (p.tags ?? []).some(t => t.toLowerCase().includes(q)),
      );
    }

    // Sort
    switch (sortKey) {
      case 'newest':     list.sort((a, b) => b.created_at.localeCompare(a.created_at)); break;
      case 'oldest':     list.sort((a, b) => a.created_at.localeCompare(b.created_at)); break;
      case 'name_az':    list.sort((a, b) => a.name.localeCompare(b.name)); break;
      case 'name_za':    list.sort((a, b) => b.name.localeCompare(a.name)); break;
      case 'price_asc':  list.sort((a, b) => a.price - b.price); break;
      case 'price_desc': list.sort((a, b) => b.price - a.price); break;
    }

    return list;
  }, [products, query, stockTab, sortKey]);

  // Tab counts
  const counts = useMemo(() => ({
    all:          products.length,
    in_stock:     products.filter(p => p.stock_status === 'in_stock').length,
    limited:      products.filter(p => p.stock_status === 'limited').length,
    out_of_stock: products.filter(p => p.stock_status === 'out_of_stock').length,
    pending:      products.filter(p => !p.is_approved).length,
  }), [products]);

  // ── Actions ─────────────────────────────────────────────────────────────────

  const cycleStock = async (product: Product) => {
    const idx  = STOCK_CYCLE.indexOf(product.stock_status as typeof STOCK_CYCLE[number]);
    const next = STOCK_CYCLE[(idx + 1) % STOCK_CYCLE.length];
    setProducts(prev => prev.map(p => p.id === product.id ? { ...p, stock_status: next } : p));
    const { error } = await updateProductStock(product.id, next);
    if (error) {
      setProducts(prev => prev.map(p => p.id === product.id ? { ...p, stock_status: product.stock_status } : p));
      Alert.alert('Error', 'Could not update stock status.');
    }
  };

  const confirmDelete = (product: Product) => {
    Alert.alert(
      'Delete Product',
      `Delete "${product.name}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: async () => {
            setProducts(prev => prev.filter(p => p.id !== product.id));
            const { error } = await deleteProduct(product.id);
            if (error) {
              setProducts(prev => [product, ...prev]);
              Alert.alert('Error', 'Could not delete. Please try again.');
            }
          },
        },
      ],
    );
  };

  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const deleteSelected = () => {
    if (selected.size === 0) return;
    Alert.alert(
      'Delete Selected',
      `Delete ${selected.size} product${selected.size > 1 ? 's' : ''}? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Delete (${selected.size})`, style: 'destructive',
          onPress: async () => {
            const ids = [...selected];
            setProducts(prev => prev.filter(p => !ids.includes(p.id)));
            setSelected(new Set());
            setSelectMode(false);
            // Fire-and-forget deletes in parallel
            await Promise.all(ids.map(id => deleteProduct(id)));
          },
        },
      ],
    );
  };

  const exitSelectMode = () => { setSelectMode(false); setSelected(new Set()); };

  // ── Render item (list) ──────────────────────────────────────────────────────

  const renderListItem = useCallback(({ item: product }: { item: Product }) => {
    const stock    = STOCK_META[product.stock_status] ?? STOCK_META.in_stock;
    const category = CATEGORIES.find(c => c.id === product.category_id);
    const isSelected = selected.has(product.id);

    return (
      <TouchableOpacity
        style={[st.listCard, selectMode && isSelected && st.listCardSelected]}
        onLongPress={() => { setSelectMode(true); toggleSelect(product.id); }}
        onPress={() => {
          if (selectMode) { toggleSelect(product.id); return; }
        }}
        activeOpacity={0.85}
      >
        {/* Select checkbox */}
        {selectMode && (
          <View style={[st.checkbox, isSelected && st.checkboxSelected]}>
            {isSelected && <Ionicons name="checkmark" size={13} color={colors.white} />}
          </View>
        )}

        {/* Image */}
        {product.images[0] ? (
          <Image source={{ uri: product.images[0] }} style={st.listThumb} />
        ) : (
          <View style={[st.listThumb, st.listThumbEmpty]}>
            <Text style={{ fontSize: 22 }}>📦</Text>
          </View>
        )}

        {/* Info */}
        <View style={st.listInfo}>
          <Text style={st.listName} numberOfLines={1}>{product.name}</Text>
          <Text style={st.listCategory} numberOfLines={1}>
            {category?.icon} {category?.name ?? '—'}
          </Text>
          <Text style={st.listPrice}>
            {CURRENCIES[product.currency] ?? product.currency}{product.price.toFixed(2)}
          </Text>
          <View style={st.listBadges}>
            <TouchableOpacity
              style={[st.stockBadge, { backgroundColor: stock.bg }]}
              onPress={() => cycleStock(product)}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Ionicons name={stock.icon as any} size={10} color={stock.color} />
              <Text style={[st.stockTxt, { color: stock.color }]}>{stock.label} ↻</Text>
            </TouchableOpacity>
            {!product.is_approved && (
              <View style={st.pendingBadge}>
                <Text style={st.pendingTxt}>Pending</Text>
              </View>
            )}
          </View>
        </View>

        {/* Actions */}
        {!selectMode && (
          <View style={st.listActions}>
            <TouchableOpacity
              style={st.actionBtn}
              onPress={() => router.push({ pathname: '/business/edit-product', params: { product: JSON.stringify(product) } })}
            >
              <Ionicons name="pencil-outline" size={15} color={colors.primary} />
            </TouchableOpacity>
            <TouchableOpacity style={st.actionBtn} onPress={() => confirmDelete(product)}>
              <Ionicons name="trash-outline" size={15} color={colors.error} />
            </TouchableOpacity>
          </View>
        )}
      </TouchableOpacity>
    );
  }, [selectMode, selected, products]);

  // ── Render item (grid) ──────────────────────────────────────────────────────

  const renderGridItem = useCallback(({ item: product }: { item: Product }) => {
    const stock      = STOCK_META[product.stock_status] ?? STOCK_META.in_stock;
    const isSelected = selected.has(product.id);

    return (
      <TouchableOpacity
        style={[st.gridCard, { width: gridCellW }, selectMode && isSelected && st.gridCardSelected]}
        onLongPress={() => { setSelectMode(true); toggleSelect(product.id); }}
        onPress={() => { if (selectMode) { toggleSelect(product.id); return; } }}
        activeOpacity={0.85}
      >
        {/* Select checkbox */}
        {selectMode && (
          <View style={[st.checkbox, st.checkboxGrid, isSelected && st.checkboxSelected]}>
            {isSelected && <Ionicons name="checkmark" size={11} color={colors.white} />}
          </View>
        )}

        {/* Image */}
        <View style={st.gridImgWrap}>
          {product.images[0] ? (
            <Image source={{ uri: product.images[0] }} style={st.gridImg} resizeMode="cover" />
          ) : (
            <View style={[st.gridImg, st.gridImgEmpty]}>
              <Text style={{ fontSize: 28 }}>📦</Text>
            </View>
          )}
          {/* Stock badge overlay */}
          <TouchableOpacity
            style={[st.gridStockOverlay, { backgroundColor: stock.color }]}
            onPress={() => cycleStock(product)}
          >
            <Text style={st.gridStockTxt}>{stock.label} ↻</Text>
          </TouchableOpacity>
          {!product.is_approved && (
            <View style={st.gridPendingDot}>
              <Text style={st.gridPendingTxt}>!</Text>
            </View>
          )}
        </View>

        {/* Info */}
        <View style={st.gridInfo}>
          <Text style={st.gridName} numberOfLines={2}>{product.name}</Text>
          <Text style={st.gridPrice}>
            {CURRENCIES[product.currency] ?? product.currency}{product.price.toFixed(2)}
          </Text>
        </View>

        {/* Actions row */}
        {!selectMode && (
          <View style={st.gridActions}>
            <TouchableOpacity
              style={[st.gridBtn, { backgroundColor: colors.primaryLight }]}
              onPress={() => router.push({ pathname: '/business/edit-product', params: { product: JSON.stringify(product) } })}
            >
              <Ionicons name="pencil-outline" size={13} color={colors.primary} />
              <Text style={[st.gridBtnTxt, { color: colors.primary }]}>Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[st.gridBtn, { backgroundColor: colors.errorLight }]}
              onPress={() => confirmDelete(product)}
            >
              <Ionicons name="trash-outline" size={13} color={colors.error} />
            </TouchableOpacity>
          </View>
        )}
      </TouchableOpacity>
    );
  }, [selectMode, selected, gridCellW, products]);

  // ── Header component for FlatList ───────────────────────────────────────────

  const ListHeader = (
    <View style={st.listHeader}>
      <Text style={st.resultCount}>
        {visible.length === products.length
          ? `${products.length} products`
          : `${visible.length} of ${products.length} products`}
      </Text>
      {products.length > 0 && (
        <Text style={st.longPressHint}>Long-press to multi-select</Text>
      )}
    </View>
  );

  // ── Empty state ──────────────────────────────────────────────────────────────

  const EmptyList = (
    <View style={st.emptyWrap}>
      <Text style={{ fontSize: 48 }}>
        {query ? '🔍' : stockTab !== 'all' ? '📭' : '📦'}
      </Text>
      <Text style={st.emptyTitle}>
        {query
          ? `No products match "${query}"`
          : stockTab !== 'all'
          ? `No ${STOCK_TABS.find(t => t.key === stockTab)?.label.toLowerCase()} products`
          : 'No products yet'}
      </Text>
      {!query && stockTab === 'all' && (
        <TouchableOpacity
          style={st.emptyAddBtn}
          onPress={() => router.push('/business/add-product')}
        >
          <Ionicons name="add-circle-outline" size={18} color={colors.primary} />
          <Text style={st.emptyAddTxt}>Add your first product</Text>
        </TouchableOpacity>
      )}
      {(query || stockTab !== 'all') && (
        <TouchableOpacity style={st.emptyResetBtn} onPress={() => { setQuery(''); setStockTab('all'); }}>
          <Text style={st.emptyResetTxt}>Clear filters</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  const usagePct   = Math.min((products.length / productLimit) * 100, 100);
  const usageColor = usagePct >= 100 ? colors.error : usagePct >= 80 ? colors.warning : colors.primary;

  return (
    <SafeAreaView style={st.root} edges={['bottom']}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* ── Custom header ────────────────────────────────────────────────────── */}
      <View style={st.header}>
        <View style={st.headerTop}>
          <TouchableOpacity onPress={() => router.back()} style={st.backBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>

          {selectMode ? (
            <View style={st.selectHeader}>
              <Text style={st.selectTitle}>{selected.size} selected</Text>
              <TouchableOpacity onPress={exitSelectMode} style={st.selectCancelBtn}>
                <Text style={st.selectCancelTxt}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[st.deleteSelectedBtn, selected.size === 0 && { opacity: 0.4 }]}
                onPress={deleteSelected}
                disabled={selected.size === 0}
              >
                <Ionicons name="trash" size={15} color={colors.white} />
                <Text style={st.deleteSelectedTxt}>Delete ({selected.size})</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={st.headerRight}>
              <Text style={st.headerTitle}>My Products</Text>
              {/* View mode toggle */}
              <TouchableOpacity
                style={st.viewToggleBtn}
                onPress={() => setViewMode(v => v === 'list' ? 'grid' : 'list')}
              >
                <Ionicons
                  name={viewMode === 'list' ? 'grid-outline' : 'list-outline'}
                  size={20}
                  color={colors.primary}
                />
              </TouchableOpacity>
            </View>
          )}

          {!selectMode && products.length < productLimit && (
            <TouchableOpacity
              style={st.addBtn}
              onPress={() => router.push('/business/add-product')}
            >
              <Ionicons name="add" size={18} color={colors.white} />
              <Text style={st.addBtnTxt}>Add</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Usage bar */}
        <View style={st.usageRow}>
          <Text style={st.usageLabel}>{products.length} / {productLimit} products used</Text>
          {usagePct >= 80 && usagePct < 100 && (
            <Text style={[st.usageWarning, { color: colors.warning }]}>
              {productLimit - products.length} slots left
            </Text>
          )}
          {usagePct >= 100 && (
            <Text style={[st.usageWarning, { color: colors.error }]}>Limit reached</Text>
          )}
        </View>
        <View style={st.usageTrack}>
          <View style={[st.usageFill, { width: `${usagePct}%` as `${number}%`, backgroundColor: usageColor }]} />
        </View>

        {/* Search bar */}
        <View style={st.searchWrap}>
          <Ionicons name="search-outline" size={16} color={colors.textMuted} />
          <TextInput
            style={st.searchInput}
            placeholder="Search by name, tag…"
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            autoCapitalize="none"
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close-circle" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {/* Stock filter tabs */}
        <View style={st.tabsWrap}>
          {STOCK_TABS.map(tab => {
            const active = stockTab === tab.key;
            const count  = counts[tab.key];
            return (
              <TouchableOpacity
                key={tab.key}
                style={[st.filterTab, active && { borderBottomColor: tab.color ?? colors.primary, borderBottomWidth: 2.5 }]}
                onPress={() => setStockTab(tab.key)}
              >
                <Text style={[st.filterTabTxt, active && { color: tab.color ?? colors.primary, fontWeight: '700' }]}>
                  {tab.label}
                </Text>
                {count > 0 && (
                  <View style={[st.filterTabBadge, active && { backgroundColor: tab.color ?? colors.primary }]}>
                    <Text style={[st.filterTabBadgeTxt, active && { color: colors.white }]}>{count}</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Sort bar */}
        <View style={st.sortBar}>
          <TouchableOpacity style={st.sortBtn} onPress={toggleSort}>
            <Ionicons name="swap-vertical-outline" size={15} color={colors.primary} />
            <Text style={st.sortBtnTxt}>
              {SORT_OPTIONS.find(s => s.key === sortKey)?.label}
            </Text>
            <Ionicons name={sortOpen ? 'chevron-up' : 'chevron-down'} size={13} color={colors.primary} />
          </TouchableOpacity>
          <Text style={st.sortCount}>
            {visible.length} result{visible.length !== 1 ? 's' : ''}
          </Text>
        </View>

        {/* Sort dropdown */}
        {sortOpen && (
          <View style={st.sortDropdown}>
            {SORT_OPTIONS.map(opt => (
              <TouchableOpacity
                key={opt.key}
                style={[st.sortOption, sortKey === opt.key && st.sortOptionActive]}
                onPress={() => { setSortKey(opt.key); setSortOpen(false); }}
              >
                <Text style={[st.sortOptionTxt, sortKey === opt.key && st.sortOptionTxtActive]}>
                  {opt.label}
                </Text>
                {sortKey === opt.key && (
                  <Ionicons name="checkmark" size={15} color={colors.primary} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {/* ── Product list / grid ───────────────────────────────────────────────── */}
      {viewMode === 'list' ? (
        <FlatList
          data={visible}
          keyExtractor={item => item.id}
          renderItem={renderListItem}
          contentContainerStyle={st.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          removeClippedSubviews
          windowSize={10}
          maxToRenderPerBatch={15}
          initialNumToRender={12}
          getItemLayout={(_, index) => ({ length: 84, offset: 84 * index, index })}
          ListHeaderComponent={() => ListHeader}
          ListEmptyComponent={() => EmptyList}
          ItemSeparatorComponent={() => <View style={st.separator} />}
        />
      ) : (
        <FlatList
          key={`grid-${gridCols}`}
          data={visible}
          keyExtractor={item => item.id}
          numColumns={gridCols}
          renderItem={renderGridItem}
          contentContainerStyle={[st.gridContent, { paddingHorizontal: spacing.xl - GAP / 2 }]}
          columnWrapperStyle={gridCols > 1 ? { gap: GAP } : undefined}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          removeClippedSubviews
          windowSize={10}
          maxToRenderPerBatch={12}
          initialNumToRender={10}
          ListHeaderComponent={() => ListHeader}
          ListEmptyComponent={() => EmptyList}
        />
      )}

      {/* ── Floating Add button ───────────────────────────────────────────────── */}
      {!selectMode && products.length < productLimit && (
        <TouchableOpacity
          style={st.fab}
          onPress={() => router.push('/business/add-product')}
          activeOpacity={0.85}
        >
          <Ionicons name="add" size={26} color={colors.white} />
        </TouchableOpacity>
      )}
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },

  // Header
  header: {
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    paddingBottom: spacing.xs,
  },
  headerTop: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  backBtn: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  headerRight: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerTitle: { flex: 1, ...typography.h3, color: colors.text },
  viewToggleBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: colors.primaryLight,
    alignItems: 'center', justifyContent: 'center',
  },
  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md, paddingVertical: 8,
    borderRadius: borderRadius.full,
  },
  addBtnTxt: { fontSize: 13, fontWeight: '700', color: colors.white },

  // Select mode header
  selectHeader: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  selectTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  selectCancelBtn: { paddingHorizontal: spacing.md, paddingVertical: 6 },
  selectCancelTxt: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  deleteSelectedBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: colors.error,
    paddingHorizontal: spacing.md, paddingVertical: 8,
    borderRadius: borderRadius.full,
  },
  deleteSelectedTxt: { fontSize: 13, fontWeight: '700', color: colors.white },

  // Usage bar
  usageRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.xl, marginBottom: 4,
  },
  usageLabel: { fontSize: 11, color: colors.textMuted },
  usageWarning: { fontSize: 11, fontWeight: '700' },
  usageTrack: { height: 3, marginHorizontal: spacing.xl, backgroundColor: colors.border, borderRadius: 2, marginBottom: spacing.sm },
  usageFill: { height: '100%', borderRadius: 2 },

  // Search
  searchWrap: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    marginHorizontal: spacing.xl, marginBottom: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1.5, borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: Platform.OS === 'ios' ? 10 : 7,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.text },

  // Filter tabs
  tabsWrap: {
    flexDirection: 'row',
    paddingHorizontal: spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    marginBottom: 0,
  },
  filterTab: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingVertical: 10, paddingHorizontal: spacing.sm,
    borderBottomWidth: 2.5, borderBottomColor: 'transparent',
    marginRight: spacing.xs,
  },
  filterTabTxt: { fontSize: 12, fontWeight: '500', color: colors.textMuted },
  filterTabBadge: {
    backgroundColor: colors.surface,
    paddingHorizontal: 5, paddingVertical: 1,
    borderRadius: borderRadius.full, minWidth: 18, alignItems: 'center',
  },
  filterTabBadgeTxt: { fontSize: 10, fontWeight: '700', color: colors.textSecondary },

  // Sort bar
  sortBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.xl, paddingVertical: 8,
    backgroundColor: colors.surface,
  },
  sortBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  sortBtnTxt: { fontSize: 12, fontWeight: '600', color: colors.primary },
  sortCount: { fontSize: 12, color: colors.textMuted },
  sortDropdown: {
    position: 'absolute', top: '100%', left: spacing.xl, right: spacing.xl, zIndex: 100,
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.lg,
    borderWidth: 1, borderColor: colors.border,
    ...shadows.md,
  },
  sortOption: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.lg, paddingVertical: 13,
    borderBottomWidth: 1, borderBottomColor: colors.borderLight,
  },
  sortOptionActive: { backgroundColor: colors.primaryLight },
  sortOptionTxt: { fontSize: 14, color: colors.text },
  sortOptionTxtActive: { color: colors.primary, fontWeight: '600' },

  // List result header
  listHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.sm,
  },
  resultCount: { fontSize: 12, color: colors.textMuted, fontWeight: '500' },
  longPressHint: { fontSize: 11, color: colors.textMuted, fontStyle: 'italic' },

  // List item
  listContent: { paddingBottom: 100 },
  separator: { height: 1, backgroundColor: colors.borderLight, marginLeft: 76 + spacing.xl },
  listCard: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: spacing.xl, paddingVertical: spacing.md,
    backgroundColor: colors.background,
    gap: spacing.md,
  },
  listCardSelected: { backgroundColor: colors.primaryLight },
  checkbox: {
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 2, borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  checkboxSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  listThumb: { width: 60, height: 60, borderRadius: borderRadius.md, backgroundColor: colors.surface },
  listThumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  listInfo: { flex: 1, gap: 2 },
  listName: { fontSize: 14, fontWeight: '600', color: colors.text },
  listCategory: { fontSize: 11, color: colors.textMuted },
  listPrice: { fontSize: 15, fontWeight: '800', color: colors.primary },
  listBadges: { flexDirection: 'row', gap: spacing.xs, marginTop: 2, flexWrap: 'wrap' },
  stockBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    paddingHorizontal: 7, paddingVertical: 3, borderRadius: borderRadius.full,
  },
  stockTxt: { fontSize: 10, fontWeight: '700' },
  pendingBadge: {
    backgroundColor: colors.warningLight,
    paddingHorizontal: 7, paddingVertical: 3, borderRadius: borderRadius.full,
  },
  pendingTxt: { fontSize: 10, fontWeight: '700', color: colors.warning },
  listActions: { flexDirection: 'column', gap: spacing.sm },
  actionBtn: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center',
    ...shadows.sm,
  },

  // Grid item
  gridContent: { paddingTop: spacing.md, paddingBottom: 100 },
  gridCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    marginBottom: spacing.md,
    borderWidth: 1, borderColor: colors.border,
    ...shadows.sm,
  },
  gridCardSelected: { borderColor: colors.primary, borderWidth: 2 },
  gridImgWrap: { position: 'relative', aspectRatio: 1 },
  gridImg: { width: '100%', height: '100%', backgroundColor: colors.surface },
  gridImgEmpty: { alignItems: 'center', justifyContent: 'center' },
  gridStockOverlay: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    paddingVertical: 4, alignItems: 'center',
    backgroundColor: colors.success + 'DD',
  },
  gridStockTxt: { fontSize: 10, fontWeight: '700', color: colors.white },
  gridPendingDot: {
    position: 'absolute', top: 6, right: 6,
    width: 18, height: 18, borderRadius: 9,
    backgroundColor: colors.warning,
    alignItems: 'center', justifyContent: 'center',
  },
  gridPendingTxt: { fontSize: 11, fontWeight: '900', color: colors.white },
  checkboxGrid: { position: 'absolute', top: 6, left: 6, zIndex: 10 },
  gridInfo: { padding: spacing.sm, gap: 2 },
  gridName: { fontSize: 12, fontWeight: '600', color: colors.text, lineHeight: 17 },
  gridPrice: { fontSize: 13, fontWeight: '800', color: colors.primary },
  gridActions: { flexDirection: 'row', gap: spacing.xs, padding: spacing.sm, paddingTop: 0 },
  gridBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 3, paddingVertical: 6, borderRadius: borderRadius.md,
  },
  gridBtnTxt: { fontSize: 11, fontWeight: '700' },

  // Empty
  emptyWrap: { alignItems: 'center', paddingTop: 60, paddingHorizontal: spacing.xxl, gap: spacing.md },
  emptyTitle: { fontSize: 15, fontWeight: '600', color: colors.textSecondary, textAlign: 'center' },
  emptyAddBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.xl, paddingVertical: 10,
    borderRadius: borderRadius.full,
    borderWidth: 1.5, borderColor: colors.primary,
  },
  emptyAddTxt: { fontSize: 14, fontWeight: '700', color: colors.primary },
  emptyResetBtn: {
    paddingHorizontal: spacing.lg, paddingVertical: 8,
    borderRadius: borderRadius.full,
    borderWidth: 1, borderColor: colors.border,
  },
  emptyResetTxt: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },

  // FAB
  fab: {
    position: 'absolute', right: spacing.xl, bottom: spacing.xl + 10,
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
    ...shadows.lg,
  },
});
