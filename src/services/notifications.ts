/**
 * Push notification helpers for Dakakeen.
 *
 * Usage:
 *   Call `registerPushToken(userId)` once after the user signs in.
 *   The token is saved to Supabase and used by the server to send notifications.
 *
 * Server-side sending is done via the Expo Push API (no FCM credentials needed
 * during development; add them in the Expo dashboard before production).
 */

import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

// Expo Go on Android no longer supports remote push notifications since SDK 53.
// Calling getExpoPushTokenAsync() inside Expo Go on Android logs a warning and
// returns nothing useful. To receive remote pushes on Android, run a
// development build (eas build --profile development) instead of Expo Go.
// Local notifications still work in Expo Go on both platforms.
const isExpoGo = Constants.appOwnership === 'expo';

// ── Local notification handler (foreground) ───────────────────────────────────
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowInAppNotificationBanner: true,
  }),
});

// ── Register token ────────────────────────────────────────────────────────────

/**
 * Requests permission, obtains the Expo Push Token, and upserts it in the
 * `push_tokens` table so the server can reach this device.
 *
 * Safe to call multiple times — it upserts (no duplicates).
 */
export async function registerPushToken(userId: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  if (Platform.OS === 'web') return;

  // Skip remote push token registration in Expo Go on Android.
  // SDK 53+ requires a development/native build for Android remote pushes.
  if (isExpoGo && Platform.OS === 'android') return;

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;

  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') return; // user declined

  // Expo Push Token — works in Expo Go and production builds
  const tokenData = await Notifications.getExpoPushTokenAsync({
    projectId: 'dakakeen', // Matches your EAS project slug
  }).catch(() => null);

  if (!tokenData) return;

  await supabase.from('push_tokens').upsert(
    {
      user_id: userId,
      token: tokenData.data,
      platform: Platform.OS,
    },
    { onConflict: 'user_id,token' },
  );
}

/**
 * Removes the current device token from the DB when the user signs out,
 * so they stop receiving notifications on this device.
 */
export async function unregisterPushToken(userId: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  if (Platform.OS === 'web') return;
  if (isExpoGo && Platform.OS === 'android') return;

  const tokenData = await Notifications.getExpoPushTokenAsync({
    projectId: 'dakakeen',
  }).catch(() => null);

  if (!tokenData) return;

  await supabase
    .from('push_tokens')
    .delete()
    .eq('user_id', userId)
    .eq('token', tokenData.data);
}
