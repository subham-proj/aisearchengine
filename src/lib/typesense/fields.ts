/**
 * Canonical Typesense field names for the products collection, centralized so
 * the schema, search queries, and filter builders never drift on a raw string.
 */
export const ProductField = {
  ID: "product_id",
  NAME: "product_name",
  IMAGE: "product_image",
  CATEGORY: "product_category",
  DESCRIPTION: "description",
  PRICE: "price",
  AVG_RATING: "avgrating",
  RATING_COUNT: "rating_count",
  EMBEDDING: "embedding",
} as const;

/** Fields the embedding vector is generated from (server-side, at import time). */
export const EMBEDDING_SOURCE_FIELDS = [
  ProductField.NAME,
  ProductField.DESCRIPTION,
  ProductField.CATEGORY,
] as const;

/** `query_by` set for hybrid search: keyword fields plus the semantic embedding. */
export const QUERY_BY_HYBRID = [
  ProductField.NAME,
  ProductField.DESCRIPTION,
  ProductField.EMBEDDING,
].join(",");

/** `query_by` set for keyword-only search (used with a wildcard match). */
export const QUERY_BY_TEXT = [ProductField.NAME, ProductField.DESCRIPTION].join(
  ",",
);

/** Typesense wildcard query that matches every document. */
export const WILDCARD_QUERY = "*";
