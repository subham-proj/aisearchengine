/**
 * Shape of a product document as stored in Typesense and returned to the
 * client. The `embedding` vector field lives on the collection but is
 * intentionally excluded from this type (and from search responses) — it is
 * large and the UI never needs it.
 */
export interface ProductDocument {
  product_id: string;
  product_name: string;
  product_image: string;
  product_category: string;
  description: string;
  price: number;
  avgrating: number;
  rating_count: number;
}

/** Normalized search payload returned by `GET /api/search`. */
export interface ProductSearchResponse {
  query: string;
  page: number;
  per_page: number;
  found: number;
  results: ProductDocument[];
}

/** Type-ahead payload returned by `GET /api/suggest`. */
export interface ProductSuggestResponse {
  suggestions: ProductDocument[];
}

/** Standard error body returned by the API routes. */
export interface ApiErrorResponse {
  error: string;
  detail?: string;
}
