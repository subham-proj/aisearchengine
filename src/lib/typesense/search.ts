import { getTypesenseClient, PRODUCTS_COLLECTION } from "@/lib/typesense/client";
import {
  ProductField,
  QUERY_BY_HYBRID,
  QUERY_BY_TEXT,
  WILDCARD_QUERY,
} from "@/lib/typesense/fields";
import { buildFilterBy, buildSortBy } from "@/lib/typesense/filters";
import { parseSearchQuery } from "@/lib/query/parse";
import type { ProductDocument, ProductSearchResponse } from "@/types/product";

const PER_PAGE = 10;
// Fusion weight for the vector (semantic) portion of hybrid search:
// 0.2 => 20% semantic, 80% keyword.
const HYBRID_ALPHA = 0.2;

const globalForSearch = globalThis as unknown as {
  __productCategories?: string[];
};

/** Upper bound on distinct categories fetched for the parser prompt. */
const MAX_FACET_VALUES = 250;

/**
 * Distinct `product_category` values, fetched once via a facet query and cached
 * on `globalThis`. Feeds the LLM query parser (so it can map "keyboards" to the
 * exact catalog category) and validates the category it returns.
 *
 * On failure it returns an empty list (and does not cache it) rather than
 * throwing — search should still work without category mapping, and a
 * transient Typesense error should not permanently poison the cache.
 */
export async function getProductCategories(): Promise<string[]> {
  if (globalForSearch.__productCategories) {
    return globalForSearch.__productCategories;
  }

  try {
    const client = getTypesenseClient();
    const result = await client
      .collections<ProductDocument>(PRODUCTS_COLLECTION)
      .documents()
      .search({
        q: WILDCARD_QUERY,
        query_by: ProductField.NAME,
        facet_by: ProductField.CATEGORY,
        max_facet_values: MAX_FACET_VALUES,
        per_page: 0,
      });

    const counts =
      result.facet_counts?.find((f) => f.field_name === ProductField.CATEGORY)
        ?.counts ?? [];
    const categories = counts.map((c) => c.value);

    globalForSearch.__productCategories = categories;
    return categories;
  } catch (error) {
    console.error("Failed to fetch product categories", error);
    return [];
  }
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
  const searchQ = hasTerms ? terms : WILDCARD_QUERY;

  const { results } = await client.multiSearch.perform<[ProductDocument]>({
    searches: [
      {
        collection: PRODUCTS_COLLECTION,
        q: searchQ,
        // Only blend in the embedding (and vector query) when there are real
        // keywords to embed; a wildcard match has no text to vectorize.
        query_by: hasTerms ? QUERY_BY_HYBRID : QUERY_BY_TEXT,
        ...(hasTerms
          ? {
              vector_query: `${ProductField.EMBEDDING}:([], alpha: ${HYBRID_ALPHA})`,
            }
          : {}),
        ...(filterBy ? { filter_by: filterBy } : {}),
        ...(sortBy ? { sort_by: sortBy } : {}),
        exclude_fields: ProductField.EMBEDDING,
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
