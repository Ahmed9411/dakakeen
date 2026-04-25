/**
 * External-link helpers shared by the shop and product detail screens.
 *
 *  - openDirectionsToBusiness: opens the device map app with driving
 *    directions from the user's current location to the shop. Prefers
 *    lat/lng for precision, then falls back to the address, then to a
 *    "shop name + city, country" search query.
 *
 *  - openWhatsAppForProduct: launches WhatsApp with a pre-filled message
 *    that names the product and price so the shop owner immediately
 *    knows which item the buyer is asking about.
 *
 *  - openWhatsAppForShop: friendly default "found you on Dakakeen"
 *    opener for the shop detail page.
 */

import { Linking } from 'react-native';
import type { Business, Product } from '../types';

const CURRENCY_SYMBOLS: Record<string, string> = {
  EUR: '€', GBP: '£', USD: '$', CAD: 'CA$',
};

type DirectionsTarget = Pick<
  Business,
  'latitude' | 'longitude' | 'address' | 'city' | 'country' | 'shop_name'
>;

/**
 * Open driving directions to a business. Origin is omitted, so Google Maps
 * fills it in from the device's current location (the user is prompted for
 * location permission the first time the maps app opens).
 *
 * Universal `google.com/maps/dir/?api=1` URL works on iOS, Android, and web:
 *  - iOS with Google Maps installed → opens Google Maps app
 *  - iOS without it → opens Safari → Google Maps web (asks for location)
 *  - Android → opens Google Maps app
 */
export function openDirectionsToBusiness(b: DirectionsTarget): void {
  let destination = '';
  if (b.latitude != null && b.longitude != null) {
    destination = `${b.latitude},${b.longitude}`;
  } else if (b.address) {
    destination = b.address;
  } else if (b.city && b.country) {
    destination = `${b.shop_name ?? ''} ${b.city}, ${b.country}`.trim();
  } else if (b.city) {
    destination = `${b.shop_name ?? ''} ${b.city}`.trim();
  } else {
    return;
  }
  const dest = encodeURIComponent(destination);
  const url = `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=driving`;
  Linking.openURL(url).catch(() => {
    // Last-resort fallback — open a plain map search if directions URL is blocked.
    Linking.openURL(`https://maps.google.com/?q=${dest}`).catch(() => {});
  });
}

/**
 * Open WhatsApp with a pre-filled enquiry that identifies the exact
 * product the buyer is asking about. The message includes:
 *   - product name (bolded with WhatsApp markdown)
 *   - price + currency
 *   - short description (truncated to ~120 chars) when present
 *   - first image URL — WhatsApp shows a thumbnail preview from this
 *   - canonical product page link (dakakeen.app/product/<id>)
 *
 * Returns false if the seller has no WhatsApp number on file.
 */
export function openWhatsAppForProduct(
  product: Pick<Product, 'id' | 'name' | 'price' | 'currency' | 'images' | 'description'>,
  whatsapp: string | null | undefined,
  shopName?: string,
): boolean {
  if (!whatsapp) return false;
  const num = whatsapp.replace(/\D/g, '');
  if (!num) return false;

  const symbol = CURRENCY_SYMBOLS[product.currency] ?? product.currency;
  const firstImage = product.images?.[0];
  const productLink = `https://dakakeen.app/product/${product.id}`;
  const desc = product.description?.trim();
  const shortDesc =
    desc && desc.length > 0
      ? desc.length > 120 ? desc.slice(0, 117).trimEnd() + '...' : desc
      : null;

  const lines: string[] = [
    `Hi${shopName ? ` ${shopName}` : ''}! I'm interested in this product on Dakakeen:`,
    '',
    `*${product.name}* — ${symbol}${product.price}`,
  ];
  if (shortDesc) lines.push(shortDesc);
  if (firstImage) lines.push(firstImage);
  lines.push(productLink);
  lines.push('');
  lines.push('Is it still available?');

  const msg = encodeURIComponent(lines.join('\n'));
  Linking.openURL(`https://wa.me/${num}?text=${msg}`);
  return true;
}

/** Open WhatsApp with a friendly "found your shop on Dakakeen" message. */
export function openWhatsAppForShop(
  shopName: string,
  whatsapp: string | null | undefined,
): boolean {
  if (!whatsapp) return false;
  const num = whatsapp.replace(/\D/g, '');
  if (!num) return false;
  const msg = encodeURIComponent(
    `Hi! I found *${shopName}* on Dakakeen and would like to know more.`,
  );
  Linking.openURL(`https://wa.me/${num}?text=${msg}`);
  return true;
}
