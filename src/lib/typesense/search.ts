import { getTypesenseClient, PRODUCTS_COLLECTION } from "@/lib/typesense/client";
import type { ProductDocument, ProductSearchResponse } from "@/types/product";

const SUGGEST_LIMIT = 5;
const PER_PAGE = 10;
// Fusion weight for the vector (semantic) portion of hybrid search:
// 0.2 => 20% semantic, 80% keyword.
const HYBRID_ALPHA = 0.2;

/**
 * Type-ahead suggestions: the original hybrid config (BM25 over
 * product_name/description + semantic embedding), capped at 5 results. Used by
 * the live suggestion dropdown.
 */
export async function suggestProducts(q: string): Promise<ProductDocument[]> {
  const client = getTypesenseClient();

  const result = await client
    .collections<ProductDocument>(PRODUCTS_COLLECTION)
    .documents()
    .search({
      q,
      query_by: "product_name,description,embedding",
      query_by_weights: "3,2,1",
      exclude_fields: "embedding",
      per_page: SUGGEST_LIMIT,
    });

  return (result.hits ?? []).map((hit) => hit.document);
}

/**
 * Full search for the results grid via `multi_search`. The `vector_query`
 * alpha fixes the keyword/semantic blend at 80/20; the empty `[]` vector tells
 * Typesense to embed the query text using the collection's auto-embedding
 * field. Paginated at 10 results per page.
 */
export async function searchProducts({
  q,
  page = 1,
}: {
  q: string;
  page?: number;
}): Promise<ProductSearchResponse> {
  const client = getTypesenseClient();

  const { results } = await client.multiSearch.perform<[ProductDocument]>({
    searches: [
      {
        collection: PRODUCTS_COLLECTION,
        q,
        query_by: "product_name,description,embedding",
        vector_query: `embedding:([], alpha: ${HYBRID_ALPHA})`,
        exclude_fields: "embedding",
        per_page: PER_PAGE,
        page,
      },
    ],
  });

  const res = results[0];
  if ("error" in res) {
    throw new Error(typeof res.error === "string" ? res.error : "Search failed");
  }

  const hits = (res.hits ?? []).map((hit) => hit.document);

  return {
    query: q,
    page,
    per_page: PER_PAGE,
    found: res.found ?? 0,
    results: hits,
  };
}
