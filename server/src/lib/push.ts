/**
 * Expo Push Notification sender.
 * Uses the Expo Push API (https://exp.host/--/api/v2/push/send).
 * No Firebase/APNS credentials required for development with Expo Go.
 */

import { supabaseAdmin } from './supabase';

interface ExpoPushMessage {
  to: string | string[];
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound?: 'default' | null;
  badge?: number;
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

/**
 * Sends a push notification to a specific user (all their registered devices).
 * Fire-and-forget — errors are logged but never thrown.
 */
export async function sendPushToUser(
  userId: string,
  title: string,
  body: string,
  data?: Record<string, unknown>,
): Promise<void> {
  try {
    // Fetch all push tokens for this user
    const { data: rows } = await supabaseAdmin
      .from('push_tokens')
      .select('token')
      .eq('user_id', userId);

    if (!rows?.length) return;

    const tokens = rows.map(r => r.token as string).filter(Boolean);
    if (!tokens.length) return;

    // Chunk into batches of 100 (Expo API limit)
    const BATCH = 100;
    for (let i = 0; i < tokens.length; i += BATCH) {
      const batch = tokens.slice(i, i + BATCH);
      const messages: ExpoPushMessage[] = batch.map(token => ({
        to: token,
        title,
        body,
        data,
        sound: 'default',
      }));

      await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'Accept-Encoding': 'gzip, deflate',
        },
        body: JSON.stringify(messages),
      });
    }
  } catch (err) {
    console.warn('[push] sendPushToUser error:', err);
  }
}
