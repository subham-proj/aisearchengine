import { getTypesenseClient, PRODUCTS_COLLECTION } from "@/lib/typesense/client";
import type { ProductDocument, ProductSearchResponse } from "@/types/product";

export interface SearchProductsParams {
  q: string;
  page?: number;
  perPage?: number;
}

/**
 * Runs a hybrid (keyword + semantic) product search against Typesense.
 *
 * Including the `embedding` field in `query_by` triggers hybrid search:
 * Typesense combines BM25 keyword matching over `product_name`/`description`
 * with vector similarity from the auto-generated embedding, fused into one
 * ranked result set. `exclude_fields: "embedding"` keeps the large vector out
 * of the response payload.
 */
export async function searchProducts({
  q,
  page = 1,
  perPage = 10,
}: SearchProductsParams): Promise<ProductSearchResponse> {
  const client = getTypesenseClient();

  const result = await client
    .collections<ProductDocument>(PRODUCTS_COLLECTION)
    .documents()
    .search({
      q,
      query_by: "product_name,description,embedding",
      query_by_weights: "3,2,1",
      exclude_fields: "embedding",
      page,
      per_page: perPage,
    });

  const results = (result.hits ?? []).map((hit) => hit.document);

  return {
    query: q,
    page,
    per_page: perPage,
    found: result.found ?? 0,
    results,
  };
}
