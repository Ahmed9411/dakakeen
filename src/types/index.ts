export type UserRole = 'customer' | 'business_owner' | 'admin';

export interface Profile {
  id: string;
  full_name: string;
  avatar_url?: string;
  role: UserRole;
  phone?: string;
  email?: string;
  city?: string;
  bio?: string;
  created_at: string;
}

export interface DayHours {
  open: string;
  close: string;
  closed?: boolean;
}

export interface OpeningHours {
  monday?: DayHours;
  tuesday?: DayHours;
  wednesday?: DayHours;
  thursday?: DayHours;
  friday?: DayHours;
  saturday?: DayHours;
  sunday?: DayHours;
}

export interface SocialLinks {
  instagram?: string;
  tiktok?: string;
  facebook?: string;
  website?: string;
}

export interface Business {
  id: string;
  owner_id: string;
  shop_name: string;
  owner_name: string;
  category_id: string;
  description: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  social_links?: SocialLinks;
  country: string;
  country_code: string;
  city: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  delivery_available: boolean;
  opening_hours?: OpeningHours;
  logo_url?: string;
  cover_url?: string;
  is_approved: boolean;
  is_featured: boolean;
  is_verified: boolean;
  rating: number;
  review_count: number;
  promotion_text?: string;
  promotion_expires_at?: string;
  created_at: string;
  // Computed / joined
  distance?: number;
  is_open_now?: boolean;
}

export interface Product {
  id: string;
  business_id: string;
  name: string;
  price: number;
  currency: string;
  description?: string;
  /** Primary / legacy category. Always set for backward compatibility. */
  category_id: string;
  /** All categories the product belongs to (from product_categories join). */
  category_ids?: string[];
  stock_status: 'in_stock' | 'out_of_stock' | 'limited';
  delivery_available: boolean;
  pickup_available: boolean;
  city?: string;
  country?: string;
  tags?: string[];
  is_approved: boolean;
  images: string[];
  created_at: string;
  // Joined
  business?: Pick<Business, 'id' | 'shop_name' | 'city' | 'country' | 'logo_url' | 'whatsapp'>;
}

export interface Category {
  id: string;
  name: string;
  nameAr: string;
  icon: string;
  color: string;
}

export interface Review {
  id: string;
  user_id: string;
  business_id: string;
  rating: number;
  comment?: string;
  created_at: string;
  profile?: Pick<Profile, 'full_name' | 'avatar_url'>;
}

export interface Favorite {
  id: string;
  user_id: string;
  business_id?: string;
  product_id?: string;
  created_at: string;
}

export interface ProductComment {
  id: string;
  product_id: string;
  user_id: string;
  parent_id: string | null;
  body: string;
  like_count: number;
  created_at: string;
  updated_at: string;
  profile?: Pick<Profile, 'full_name' | 'avatar_url'>;
  /** Nested replies (top-level comments only, max 1 level deep) */
  replies?: ProductComment[];
  /** Populated client-side from the current user's likes */
  liked_by_me?: boolean;
}

export interface Report {
  id: string;
  user_id: string;
  business_id?: string;
  product_id?: string;
  reason: string;
  created_at: string;
}

export interface Conversation {
  id: string;
  buyer_id: string;
  seller_id: string;
  product_id?: string | null;
  business_id?: string | null;
  last_message_at: string;
  last_message_preview?: string | null;
  buyer_unread_count: number;
  seller_unread_count: number;
  created_at: string;
  // Joined (optional — only set when explicitly selected)
  buyer?: Pick<Profile, 'id' | 'full_name' | 'avatar_url'>;
  seller?: Pick<Profile, 'id' | 'full_name' | 'avatar_url'>;
  product?: Pick<Product, 'id' | 'name' | 'images' | 'price' | 'currency'>;
  business?: Pick<Business, 'id' | 'shop_name' | 'logo_url'>;
}

export type MessageType = 'text' | 'image' | 'product_inquiry';

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  /** Optional caption for image messages, required for text messages. */
  body: string | null;
  message_type: MessageType;
  /** Public URL of the chat-images object when message_type === 'image'. */
  image_url?: string | null;
  /** Snapshot payload for product_inquiry (e.g. product_name, price). */
  metadata?: Record<string, unknown> | null;
  delivered_at?: string | null;
  seen_at?: string | null;
  created_at: string;
}

export type MessageStatus = 'sent' | 'delivered' | 'seen';

export interface SearchFilters {
  query?: string;
  /** Single legacy category (kept for compatibility). */
  category?: string;
  /** Multi-category filter — products matching ANY of these are returned. */
  categories?: string[];
  country?: string;
  city?: string;
  region?: string;
  delivery_available?: boolean;
  open_now?: boolean;
  min_price?: number;
  max_price?: number;
  near_me?: boolean;
  sort?: 'distance' | 'rating' | 'newest' | 'popular';
}

export interface MapRegion {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}
