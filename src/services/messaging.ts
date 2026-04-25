/**
 * Messaging service — thin wrapper around Supabase for the chat feature.
 *
 * RLS does the heavy lifting: every query in this module is implicitly
 * scoped to conversations the caller participates in. The service layer
 * just keeps the call sites tidy.
 */

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { uploadImage } from './api';
import type { Conversation, Message } from '../types';

// ── Find-or-create ──────────────────────────────────────────────────────────
/**
 * Atomically resolves the conversation between the current user (buyer)
 * and `sellerId`. Optionally narrows on a specific product so a buyer
 * can have one chat per product with the same seller.
 *
 * Backed by the `get_or_create_conversation` RPC defined in migration 013,
 * which removes the race when both parties tap "Message" simultaneously.
 */
export async function getOrCreateConversation(args: {
  sellerId: string;
  productId?: string | null;
  businessId?: string | null;
}): Promise<{ data: Conversation | null; error: unknown }> {
  if (!isSupabaseConfigured) return { data: null, error: new Error('Demo mode') };

  const { data, error } = await supabase.rpc('get_or_create_conversation', {
    p_seller_id:   args.sellerId,
    p_product_id:  args.productId  ?? null,
    p_business_id: args.businessId ?? null,
  });
  if (error) {
    console.warn('[messaging] get_or_create_conversation failed:', error.message, error);
    return { data: null, error };
  }
  // RPC returning a row type comes back as either a bare object or a
  // single-element array depending on supabase-js version. Normalise.
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    console.warn('[messaging] get_or_create_conversation returned no row:', data);
    return { data: null, error: new Error('No conversation row returned') };
  }
  return { data: row as Conversation, error: null };
}

// ── Inbox ───────────────────────────────────────────────────────────────────
/**
 * Returns all conversations the current user is part of, freshest first,
 * with the relevant counterpart's profile and (when set) the linked product
 * + business joined for the inbox row preview.
 */
export async function getConversations(): Promise<{ data: Conversation[]; error: unknown }> {
  if (!isSupabaseConfigured) return { data: [], error: null };

  const { data, error } = await supabase
    .from('conversations')
    .select(`
      *,
      buyer:profiles!conversations_buyer_id_fkey   (id, full_name, avatar_url),
      seller:profiles!conversations_seller_id_fkey (id, full_name, avatar_url),
      product:products  (id, name, images:product_images (url, sort_order), price, currency),
      business:businesses (id, shop_name, logo_url)
    `)
    .order('last_message_at', { ascending: false });

  if (error) {
    console.warn('[messaging] getConversations failed:', error.message, error);
    return { data: [], error };
  }

  // Flatten the product images join into a string[] so it matches Product.images.
  const flat = (data ?? []).map((row: any) => {
    if (row.product?.images) {
      const imgs = Array.isArray(row.product.images) ? row.product.images : [];
      row.product.images = imgs
        .sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
        .map((img: any) => img.url);
    }
    return row as Conversation;
  });
  return { data: flat, error: null };
}

// ── Single conversation (for the chat screen header / context) ──────────────
export async function getConversation(
  conversationId: string,
): Promise<{ data: Conversation | null; error: unknown }> {
  if (!isSupabaseConfigured) return { data: null, error: null };

  const { data, error } = await supabase
    .from('conversations')
    .select(`
      *,
      buyer:profiles!conversations_buyer_id_fkey   (id, full_name, avatar_url),
      seller:profiles!conversations_seller_id_fkey (id, full_name, avatar_url),
      product:products  (id, name, images:product_images (url, sort_order), price, currency),
      business:businesses (id, shop_name, logo_url)
    `)
    .eq('id', conversationId)
    .maybeSingle();
  if (error) {
    console.warn('[messaging] getConversation failed:', error.message, error);
    return { data: null, error };
  }

  if (data?.product?.images) {
    const imgs = Array.isArray(data.product.images) ? data.product.images : [];
    data.product.images = imgs
      .sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((img: any) => img.url);
  }
  return { data: data as Conversation | null, error: null };
}

// ── Messages ────────────────────────────────────────────────────────────────
/**
 * Returns messages for a conversation in chronological order. The chat
 * screen renders these into an inverted FlatList, so the consumer
 * doesn't need to reverse the list itself.
 */
export async function getMessages(
  conversationId: string,
  limit = 50,
): Promise<{ data: Message[]; error: unknown }> {
  if (!isSupabaseConfigured) return { data: [], error: null };

  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) {
    console.warn('[messaging] getMessages failed:', error.message, error);
  }
  return { data: (data ?? []) as Message[], error };
}

export async function sendMessage(
  conversationId: string,
  senderId: string,
  body: string,
): Promise<{ data: Message | null; error: unknown }> {
  if (!isSupabaseConfigured) return { data: null, error: new Error('Demo mode') };
  const trimmed = body.trim();
  if (!trimmed) return { data: null, error: new Error('Message is empty') };

  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id: senderId,
      body: trimmed,
      message_type: 'text',
    })
    .select()
    .single();
  if (error) {
    console.warn('[messaging] sendMessage failed:', error.message, error);
  }
  return { data: data as Message | null, error };
}

/**
 * Sends an image message:
 *   1. Uploads the local file to the `chat-images` bucket under
 *      `<conversation_id>/<timestamp>_<random>.jpg`. Storage RLS
 *      requires the caller to be a participant of the conversation
 *      referenced in the path.
 *   2. Inserts a `message_type='image'` row with the resulting public
 *      URL. Caption is optional.
 *
 * On upload failure we don't insert anything, so the chat doesn't
 * end up with a half-written row pointing at no image.
 */
export async function sendImageMessage(
  conversationId: string,
  senderId: string,
  uri: string,
  caption?: string,
): Promise<{ data: Message | null; error: unknown }> {
  if (!isSupabaseConfigured) return { data: null, error: new Error('Demo mode') };

  const random = Math.random().toString(36).slice(2, 8);
  const path = `${conversationId}/${Date.now()}_${random}.jpg`;
  const publicUrl = await uploadImage('chat-images', path, uri);
  if (!publicUrl) {
    console.warn('[messaging] sendImageMessage upload failed for path', path);
    return { data: null, error: new Error('Could not upload the image. Check your connection and try again.') };
  }

  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id:       senderId,
      body:            caption?.trim() || null,
      message_type:    'image',
      image_url:       publicUrl,
    })
    .select()
    .single();
  if (error) {
    console.warn('[messaging] sendImageMessage row insert failed:', error.message, error);
  }
  return { data: data as Message | null, error };
}

/**
 * Best-effort delivery ack. Called by the recipient's client after it
 * receives a realtime payload for someone else's message. RLS allows
 * the recipient to update messages they didn't send.
 */
export async function markDelivered(messageIds: string[]): Promise<void> {
  if (!isSupabaseConfigured || messageIds.length === 0) return;
  await supabase
    .from('messages')
    .update({ delivered_at: new Date().toISOString() })
    .in('id', messageIds)
    .is('delivered_at', null);
}

/**
 * Marks every unseen message in `conversationId` from the OTHER party
 * as seen and zeroes the caller's unread counter on the conversation
 * row. Backed by the `mark_conversation_seen` RPC for atomicity.
 */
export async function markConversationSeen(conversationId: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  await supabase.rpc('mark_conversation_seen', { p_conversation_id: conversationId });
}

// ── Helpers ─────────────────────────────────────────────────────────────────
/**
 * Returns the user-id of the OTHER party in a conversation, given the
 * current user's id. The chat header uses this to render the right
 * avatar + name without re-fetching profile data.
 */
export function counterpartId(conv: Conversation, myId: string): string {
  return conv.buyer_id === myId ? conv.seller_id : conv.buyer_id;
}

export function counterpartProfile(conv: Conversation, myId: string) {
  return conv.buyer_id === myId ? conv.seller : conv.buyer;
}

export function unreadCountForUser(conv: Conversation, myId: string): number {
  return conv.buyer_id === myId ? conv.buyer_unread_count : conv.seller_unread_count;
}
