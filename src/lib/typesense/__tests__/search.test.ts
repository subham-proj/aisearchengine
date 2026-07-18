import { beforeEach, describe, expect, it, vi } from "vitest";

const multiSearchPerform = vi.fn();
const documentsSearch = vi.fn();

vi.mock("@/lib/typesense/client", () => ({
  PRODUCTS_COLLECTION: "products",
  getTypesenseClient: () => ({
    multiSearch: { perform: multiSearchPerform },
    collections: () => ({ documents: () => ({ search: documentsSearch }) }),
  }),
}));

vi.mock("@/lib/query/parse", () => ({
  parseSearchQuery: vi.fn(),
}));

import { parseSearchQuery } from "@/lib/query/parse";
import {
  getProductCategories,
  searchProducts,
} from "@/lib/typesense/search";
import type { ParsedQuery } from "@/lib/query/parse";

const globalForSearch = globalThis as unknown as {
  __productCategories?: unknown;
};

function parsed(overrides: Partial<ParsedQuery> = {}): ParsedQuery {
  return {
    search_terms: "keyboard",
    price_min: null,
    price_max: null,
    min_rating: null,
    category: null,
    sort: null,
    ...overrides,
  };
}

beforeEach(() => {
  multiSearchPerform.mockReset();
  documentsSearch.mockReset();
  globalForSearch.__productCategories = undefined;
  vi.mocked(parseSearchQuery).mockResolvedValue(parsed());
  documentsSearch.mockResolvedValue({
    facet_counts: [
      {
        field_name: "product_category",
        counts: [{ value: "Keyboards" }, { value: "Mice" }],
      },
    ],
  });
});

describe("getProductCategories", () => {
  it("returns distinct facet values and caches them", async () => {
    expect(await getProductCategories()).toEqual(["Keyboards", "Mice"]);
    await getProductCategories();
    expect(documentsSearch).toHaveBeenCalledTimes(1); // cached
  });

  it("degrades to an empty list on failure (and does not cache it)", async () => {
    documentsSearch.mockRejectedValue(new Error("down"));
    expect(await getProductCategories()).toEqual([]);
    // Not cached: a later successful call still hits Typesense.
    documentsSearch.mockResolvedValue({ facet_counts: [] });
    expect(await getProductCategories()).toEqual([]);
    expect(documentsSearch).toHaveBeenCalledTimes(2);
  });
});

describe("searchProducts", () => {
  it("runs hybrid search with filters when there are keywords", async () => {
    vi.mocked(parseSearchQuery).mockResolvedValue(
      parsed({ search_terms: "keyboard", price_max: 10000 }),
    );
    multiSearchPerform.mockResolvedValue({
      results: [{ hits: [{ document: { product_id: "1" } }], found: 5 }],
    });

    const res = await searchProducts({ q: "keyboards under 10k" });

    expect(res.found).toBe(5);
    expect(res.results).toEqual([{ product_id: "1" }]);
    expect(multiSearchPerform).toHaveBeenCalledWith({
      searches: [
        expect.objectContaining({
          q: "keyboard",
          query_by: "product_name,description,embedding",
          vector_query: expect.stringContaining("embedding:"),
          filter_by: "price:<=10000",
        }),
      ],
    });
  });

  it("uses a wildcard (no vector query) for pure-constraint queries", async () => {
    vi.mocked(parseSearchQuery).mockResolvedValue(
      parsed({ search_terms: "", price_max: 500 }),
    );
    multiSearchPerform.mockResolvedValue({
      results: [{ hits: [], found: 0 }],
    });

    await searchProducts({ q: "under 500" });

    const arg = multiSearchPerform.mock.calls[0][0].searches[0];
    expect(arg.q).toBe("*");
    expect(arg.query_by).toBe("product_name,description");
    expect(arg).not.toHaveProperty("vector_query");
    expect(arg.filter_by).toBe("price:<=500");
  });

  it("throws when Typesense returns an error result", async () => {
    multiSearchPerform.mockResolvedValue({
      results: [{ error: "bad filter" }],
    });
    await expect(searchProducts({ q: "keyboards" })).rejects.toThrow(
      "bad filter",
    );
  });
});
