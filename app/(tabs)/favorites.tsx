import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { BusinessCard } from '../../src/components/BusinessCard';
import { ProductCard } from '../../src/components/ProductCard';
import {
  getFavorites,
  getBusinessesByIds,
  getProductsByIds,
  toggleFavoriteShop,
  toggleFavoriteProduct,
} from '../../src/services/api';
import { useAuth } from '../../src/contexts/AuthContext';
import { supabase, isSupabaseConfigured } from '../../src/lib/supabase';
import { BusinessCardSkeleton } from '../../src/components/Skeleton';
import type { Business, Product } from '../../src/types';

type Tab = 'shops' | 'products';

export default function FavoritesScreen() {
  const { user, isDemoMode } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>('shops');
  const [favShopIds, setFavShopIds] = useState<string[]>([]);
  const [favProductIds, setFavProductIds] = useState<string[]>([]);
  const [favShops, setFavShops] = useState<Business[]>([]);
  const [favProducts, setFavProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const userId = user?.id ?? 'demo-user';

  const loadFavorites = useCallback(async () => {
    setLoading(true);
    const { shopIds, productIds } = await getFavorites(userId);
    setFavShopIds(shopIds);
    setFavProductIds(productIds);
    const [shopsRes, productsRes] = await Promise.all([
      getBusinessesByIds(shopIds),
      getProductsByIds(productIds),
    ]);
    setFavShops(shopsRes.data);
    setFavProducts(productsRes.data);
    setLoading(false);
  }, [userId]);

  useEffect(() => { loadFavorites(); }, [loadFavorites]);

  // Realtime: a favorite added/removed on another device (or via the
  // product/shop pages) refreshes this list immediately. Requires the
  // favorites table in the supabase_realtime publication (migration 009).
  const loadFavoritesRef = useRef(loadFavorites);
  useEffect(() => { loadFavoritesRef.current = loadFavorites; }, [loadFavorites]);
  useEffect(() => {
    if (!isSupabaseConfigured || !user) return;
    const channelName = `favorites-${user.id}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'favorites',
          filter: `user_id=eq.${user.id}`,
        },
        () => { loadFavoritesRef.current(); },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user]);

  // Third arg is the *new desired state* (false = remove from favorites).
  const removeFavShop = async (id: string) => {
    setFavShopIds(prev => prev.filter(x => x !== id));
    setFavShops(prev => prev.filter(b => b.id !== id));
    await toggleFavoriteShop(userId, id, false);
  };

  const removeFavProduct = async (id: string) => {
    setFavProductIds(prev => prev.filter(x => x !== id));
    setFavProducts(prev => prev.filter(p => p.id !== id));
    await toggleFavoriteProduct(userId, id, false);
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Following</Text>
        <Text style={styles.headerSubtitle}>
          {favShops.length} shops followed · {favProducts.length} products saved
        </Text>
      </View>

      {/* Tabs */}
      <View style={styles.tabs}>
        {(['shops', 'products'] as Tab[]).map(tab => (
          <TouchableOpacity
            key={tab}
            style={[styles.tab, activeTab === tab && styles.activeTab]}
            onPress={() => setActiveTab(tab)}
          >
            <Ionicons
              name={tab === 'shops' ? 'heart-outline' : 'pricetag-outline'}
              size={15}
              color={activeTab === tab ? colors.primary : colors.textMuted}
            />
            <Text style={[styles.tabText, activeTab === tab && styles.activeTabText]}>
              {tab === 'shops'
                ? `Following (${favShops.length})`
                : `Saved (${favProducts.length})`}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Content */}
      {loading ? (
        <ScrollView contentContainerStyle={[styles.listContent, { gap: 10 }]} showsVerticalScrollIndicator={false}>
          {Array.from({ length: 4 }).map((_, i) => <BusinessCardSkeleton key={i} />)}
        </ScrollView>
      ) : activeTab === 'shops' ? (
        favShops.length === 0 ? (
          <EmptyFavorites type="shops" />
        ) : (
          <FlatList
            data={favShops}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
              <View style={styles.shopRow}>
                <BusinessCard business={item} style={styles.shopCard} />
                <TouchableOpacity
                  style={styles.removeBtn}
                  onPress={() => removeFavShop(item.id)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="heart" size={22} color={colors.primary} />
                </TouchableOpacity>
              </View>
            )}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        )
      ) : favProducts.length === 0 ? (
        <EmptyFavorites type="products" />
      ) : (
        <FlatList
          data={favProducts}
          keyExtractor={item => item.id}
          numColumns={2}
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              style={styles.productCard}
              isFavorited
              onFavorite={() => removeFavProduct(item.id)}
            />
          )}
          contentContainerStyle={styles.gridContent}
          columnWrapperStyle={styles.gridRow}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

function EmptyFavorites({ type }: { type: Tab }) {
  return (
    <View style={emptyStyles.container}>
      <View style={emptyStyles.iconContainer}>
        <Ionicons name="heart-outline" size={48} color={colors.border} />
      </View>
      <Text style={emptyStyles.title}>No saved {type} yet</Text>
      <Text style={emptyStyles.subtitle}>
        {type === 'shops'
          ? 'Heart shops you love to follow them and get quick access here'
          : 'Save products you want to come back to later'}
      </Text>
      <TouchableOpacity
        style={emptyStyles.cta}
        onPress={() => router.push('/(tabs)/search')}
      >
        <Text style={emptyStyles.ctaText}>Browse {type}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.md, gap: 4 },
  headerTitle: { ...typography.h2, color: colors.text },
  headerSubtitle: { ...typography.body, color: colors.textMuted },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: spacing.xl,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: 4,
    marginBottom: spacing.lg,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: borderRadius.md,
  },
  activeTab: { backgroundColor: colors.surfaceElevated, ...shadows.sm },
  tabText: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  activeTabText: { color: colors.primary },
listContent: { paddingHorizontal: spacing.xl, gap: spacing.md, paddingBottom: 100 },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  shopCard: { flex: 1 },
  removeBtn: { padding: spacing.sm },
  gridContent: { paddingHorizontal: spacing.xl, paddingBottom: 100 },
  gridRow: { gap: spacing.md, marginBottom: spacing.md },
  productCard: { flex: 1 },
});

const emptyStyles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxxl, gap: spacing.lg },
  iconContainer: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { ...typography.h3, color: colors.text, textAlign: 'center' },
  subtitle: { ...typography.body, color: colors.textMuted, textAlign: 'center', lineHeight: 22 },
  cta: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xxl,
    paddingVertical: 14,
    borderRadius: borderRadius.full,
    marginTop: spacing.sm,
  },
  ctaText: { fontSize: 15, fontWeight: '700', color: colors.white },
});
