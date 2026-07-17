import type { CollectionCreateSchema } from "typesense";

import {
  EMBEDDING_MODEL,
  PRODUCTS_COLLECTION,
  getTypesenseAdminClient,
} from "@/lib/typesense/client";

/**
 * Products collection schema. The `embedding` field is an auto-embedding
 * field: Typesense generates a semantic vector server-side (using the built-in
 * `ts/all-MiniLM-L12-v2` model) from the `from` source fields on import, and
 * embeds the query with the same model at search time. This is what enables
 * hybrid (keyword + semantic) search.
 *
 * `id` is not declared here — Typesense special-cases the primary key; the
 * seed script maps `product_id` -> `id` at import time.
 */
export const PRODUCTS_SCHEMA: CollectionCreateSchema = {
  name: PRODUCTS_COLLECTION,
  fields: [
    { name: "product_id", type: "string" },
    { name: "product_name", type: "string" },
    { name: "product_image", type: "string", index: false, optional: true },
    { name: "product_category", type: "string", facet: true },
    { name: "description", type: "string" },
    { name: "price", type: "float" },
    { name: "avgrating", type: "float" },
    { name: "rating_count", type: "int32" },
    {
      name: "embedding",
      type: "float[]",
      embed: {
        from: ["product_name", "description", "product_category"],
        model_config: { model_name: EMBEDDING_MODEL },
      },
    },
  ],
  default_sorting_field: "rating_count",
};

/**
 * Creates the products collection (with embedding support) in Typesense.
 * Rejects with a Typesense `ObjectAlreadyExists` error (HTTP 409) if the
 * collection already exists — callers should surface that as non-fatal.
 */
export async function createProductsCollection() {
  const client = getTypesenseAdminClient();
  return client.collections().create(PRODUCTS_SCHEMA);
}
