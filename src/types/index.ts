export type UserRole = 'reader' | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  display_name: string;
  role: UserRole;
}

export interface SiteSettings {
  brand_name: string;
  logo_text: string;
  tagline: string;
  website_description: string;
  pinterest_url: string;
  instagram_url: string;
  contact_email: string;
  hero_heading: string;
  hero_description: string;
  hero_image: string;
  hero_metadata: string;
  featured_collection_slug: string;
  about_heading: string;
  about_intro: string;
  about_story: string;
  about_image: string;
  footer_description: string;
  newsletter_heading: string;
  newsletter_description: string;
  [key: string]: string;
}

export interface AestheticSummary {
  id: string;
  name: string;
  slug: string;
  is_published?: boolean;
}

export interface Aesthetic {
  id: string;
  name: string;
  slug: string;
  description: string;
  cover_image: string;
  tags: string[];
  display_order: number;
  is_published: boolean;
  outfit_count: number;
  created_at?: string;
  updated_at?: string;
}

export type Season = 'Spring' | 'Summer' | 'Autumn' | 'Winter' | 'All-Season';
export type GenderPresentation = 'Feminine' | 'Masculine' | 'Unisex';
export type OutfitItemCategory =
  | 'Top'
  | 'Bottom'
  | 'Outerwear'
  | 'Footwear'
  | 'Accessories'
  | 'Bags'
  | 'Jewellery'
  | 'Eyewear'
  | 'Headwear';

export interface OutfitMedia {
  id?: string;
  outfit_id?: string;
  image_url: string;
  alt_text: string;
  display_order: number;
}

export interface OutfitItem {
  id?: string;
  outfit_id?: string;
  item_category: OutfitItemCategory;
  item_name: string;
  description: string;
  image_url: string;
  external_url: string;
  display_order: number;
}

export interface CollectionRef {
  id: string;
  title: string;
  slug: string;
  season?: string;
}

export interface Outfit {
  id: string;
  title: string;
  slug: string;
  description: string;
  cover_image: string;
  aesthetic_id: string | null;
  aesthetic: AestheticSummary | null;
  clothing_style: string;
  silhouette: string;
  colour_palette: string[];
  season: Season;
  occasion: string;
  gender_presentation: GenderPresentation;
  tags: string[];
  is_featured: boolean;
  is_published: boolean;
  published_at: string | null;
  save_count: number;
  seo_title: string;
  seo_description: string;
  created_at?: string;
  updated_at?: string;
  media?: OutfitMedia[];
  items?: OutfitItem[];
  collections?: CollectionRef[];
  collection_ids?: string[];
}

export interface Collection {
  id: string;
  title: string;
  slug: string;
  description: string;
  cover_image: string;
  chapter_number: number;
  season: string;
  colour_palette: string[];
  is_featured: boolean;
  is_published: boolean;
  display_order: number;
  outfit_count: number;
  outfits: Outfit[];
  created_at?: string;
  updated_at?: string;
}

export interface DiscoverFacets {
  aesthetics: AestheticSummary[];
  styles: string[];
  silhouettes: string[];
  colours: string[];
  seasons: string[];
  occasions: string[];
  genders: string[];
}

export interface OutfitQueryParams {
  q?: string;
  aesthetic?: string;
  colour?: string;
  season?: string;
  occasion?: string;
  gender?: string;
  style?: string;
  silhouette?: string;
  collection?: string;
  tag?: string;
  sort?: 'newest' | 'most_saved' | 'featured';
  page?: number;
  limit?: number;
}

export interface OutfitsResponse {
  outfits: Outfit[];
  total: number;
  page: number;
  totalPages: number;
  facets: DiscoverFacets;
}

export interface MediaAsset {
  id: string;
  bucket_name: 'outfit-covers' | 'outfit-gallery' | 'aesthetic-covers' | 'collection-covers' | 'supporting-media';
  storage_path: string;
  public_url: string;
  alt_text: string;
  mime_type: string;
  file_size: number;
  associated_entity_type: string;
  associated_entity_id: string | null;
  is_public: boolean;
  created_at: string;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  status: 'active' | 'unsubscribed';
  consent_at: string;
  created_at: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'read' | 'replied' | 'archived';
  created_at: string;
}

export interface StudioOverviewMetrics {
  published_outfits: number;
  draft_outfits: number;
  published_collections: number;
  published_aesthetics: number;
  newsletter_subscribers: number;
  unread_messages: number;
  save_events: number;
  pinterest_shares: number;
  external_clicks: number;
  outfit_views: number;
}
