/**
 * useFavorites — single source of truth for the current user's favorited
 * shops and products. One hook per screen drives every ProductCard /
 * BusinessCard heart icon on that screen, so users can love a product or
 * follow a shop directly from the home / search / shop / favorites feeds
 * without having to open the detail page.
 *
 * Subscribes to the favorites table via Supabase realtime so updates from
 * any device or any other screen flow through immediately.
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  getFavorites,
  toggleFavoriteProduct,
  toggleFavoriteShop,
} from '../services/api';
import { useAuth } from '../contexts/AuthContext';

export function useFavorites() {
  const { user } = useAuth();
  const [shopIds, setShopIds] = useState<Set<string>>(new Set());
  const [productIds, setProductIds] = useState<Set<string>>(new Set());

  const refresh = useCallback(async () => {
    if (!user) {
      setShopIds(new Set());
      setProductIds(new Set());
      return;
    }
    const { shopIds: ss, productIds: ps } = await getFavorites(user.id);
    setShopIds(new Set(ss));
    setProductIds(new Set(ps));
  }, [user]);

  useEffect(() => { refresh(); }, [refresh]);

  // Realtime: any insert/delete on favorites for this user re-fetches and
  // refreshes every heart icon on the current screen.
  useEffect(() => {
    if (!isSupabaseConfigured || !user) return;
    const channelName = `favs-hook-${user.id}-${Math.random().toString(36).slice(2, 8)}`;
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
        () => { refresh(); },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, refresh]);

  const isProductFavorited = useCallback(
    (productId: string) => productIds.has(productId),
    [productIds],
  );

  const isShopFavorited = useCallback(
    (shopId: string) => shopIds.has(shopId),
    [shopIds],
  );

  // Tap handlers — optimistic update + DB write. The realtime subscription
  // will re-confirm the state shortly after.
  const toggleProduct = useCallback(
    async (productId: string) => {
      if (!user) return;
      const next = !productIds.has(productId);
      setProductIds(prev => {
        const s = new Set(prev);
        if (next) s.add(productId); else s.delete(productId);
        return s;
      });
      await toggleFavoriteProduct(user.id, productId, next);
    },
    [user, productIds],
  );

  const toggleShop = useCallback(
    async (shopId: string) => {
      if (!user) return;
      const next = !shopIds.has(shopId);
      setShopIds(prev => {
        const s = new Set(prev);
        if (next) s.add(shopId); else s.delete(shopId);
        return s;
      });
      await toggleFavoriteShop(user.id, shopId, next);
    },
    [user, shopIds],
  );

  return {
    isProductFavorited,
    isShopFavorited,
    toggleProduct,
    toggleShop,
    /** Read-only sets — useful for length / iteration. */
    productIds,
    shopIds,
    refresh,
  };
}
