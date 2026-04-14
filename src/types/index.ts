export type UserRole = 'customer' | 'business_owner' | 'admin';

export interface Profile {
  id: string;
  full_name: string;
  avatar_url?: string;
  role: UserRole;
  phone?: string;
  email?: string;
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
  category_id: string;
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

export interface Report {
  id: string;
  user_id: string;
  business_id?: string;
  product_id?: string;
  reason: string;
  created_at: string;
}

export interface SearchFilters {
  query?: string;
  category?: string;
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
