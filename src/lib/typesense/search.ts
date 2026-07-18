import { getTypesenseClient, PRODUCTS_COLLECTION } from "@/lib/typesense/client";
import { buildFilterBy, buildSortBy } from "@/lib/typesense/filters";
import { parseSearchQuery } from "@/lib/query/parse";
import type { ProductDocument, ProductSearchResponse } from "@/types/product";

const SUGGEST_LIMIT = 5;
const PER_PAGE = 10;
// Fusion weight for the vector (semantic) portion of hybrid search:
// 0.2 => 20% semantic, 80% keyword.
const HYBRID_ALPHA = 0.2;

const globalForSearch = globalThis as unknown as {
  __productCategories?: string[];
};

/**
 * Distinct `product_category` values, fetched once via a facet query and cached
 * on `globalThis`. Feeds the LLM query parser (so it can map "keyboards" to the
 * exact catalog category) and validates the category it returns.
 */
export async function getProductCategories(): Promise<string[]> {
  if (globalForSearch.__productCategories) {
    return globalForSearch.__productCategories;
  }

  const client = getTypesenseClient();
  const result = await client
    .collections<ProductDocument>(PRODUCTS_COLLECTION)
    .documents()
    .search({
      q: "*",
      query_by: "product_name",
      facet_by: "product_category",
      max_facet_values: 250,
      per_page: 0,
    });

  const counts =
    result.facet_counts?.find((f) => f.field_name === "product_category")
      ?.counts ?? [];
  const categories = counts.map((c) => c.value);

  globalForSearch.__productCategories = categories;
  return categories;
}

/**
 * Type-ahead suggestions: the original hybrid config (BM25 over
 * product_name/description + semantic embedding), capped at 5 results. Used by
 * the live suggestion dropdown. Intentionally NOT run through the LLM parser —
 * suggestions stay fast and unfiltered.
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
 * Full search for the results grid via `multi_search`. The raw query is first
 * parsed by the LLM into structured constraints (price/rating/category/sort),
 * which become a Typesense `filter_by`/`sort_by`; the residual keywords drive
 * hybrid (keyword + semantic) matching. When the query is pure constraints
 * (e.g. "under 10k") the keyword text is empty, so we match all docs with `*`
 * and skip the vector query (there's nothing to embed). Paginated at 10/page.
 */
export async function searchProducts({
  q,
  page = 1,
}: {
  q: string;
  page?: number;
}): Promise<ProductSearchResponse> {
  const client = getTypesenseClient();

  const categories = await getProductCategories();
  const parsed = await parseSearchQuery(q, categories);
  const filterBy = buildFilterBy(parsed);
  const sortBy = buildSortBy(parsed);

  const terms = parsed.search_terms.trim();
  const hasTerms = terms.length > 0;
  const searchQ = hasTerms ? terms : "*";

  const { results } = await client.multiSearch.perform<[ProductDocument]>({
    searches: [
      {
        collection: PRODUCTS_COLLECTION,
        q: searchQ,
        // Only blend in the embedding (and vector query) when there are real
        // keywords to embed; a wildcard match has no text to vectorize.
        query_by: hasTerms
          ? "product_name,description,embedding"
          : "product_name,description",
        ...(hasTerms
          ? { vector_query: `embedding:([], alpha: ${HYBRID_ALPHA})` }
          : {}),
        ...(filterBy ? { filter_by: filterBy } : {}),
        ...(sortBy ? { sort_by: sortBy } : {}),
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
