import { describe, expect, it } from "vitest";

import { buildFilterBy, buildSortBy } from "@/lib/typesense/filters";
import type { ParsedQuery } from "@/lib/query/parse";

/** A ParsedQuery with no constraints; override fields per test. */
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

describe("buildFilterBy", () => {
  it("returns undefined when there are no constraints", () => {
    expect(buildFilterBy(parsed())).toBeUndefined();
  });

  it("builds an upper price bound", () => {
    expect(buildFilterBy(parsed({ price_max: 10000 }))).toBe("price:<=10000");
  });

  it("builds a lower price bound", () => {
    expect(buildFilterBy(parsed({ price_min: 500 }))).toBe("price:>=500");
  });

  it("combines a price range with &&", () => {
    expect(buildFilterBy(parsed({ price_min: 500, price_max: 10000 }))).toBe(
      "price:>=500 && price:<=10000",
    );
  });

  it("builds a rating floor", () => {
    expect(buildFilterBy(parsed({ min_rating: 4 }))).toBe("avgrating:>=4");
  });

  it("exact-matches category with backticks (spaces safe)", () => {
    expect(buildFilterBy(parsed({ category: "Home & Kitchen" }))).toBe(
      "product_category:=`Home & Kitchen`",
    );
  });

  it("combines every constraint in order", () => {
    expect(
      buildFilterBy(
        parsed({
          price_min: 500,
          price_max: 10000,
          min_rating: 4,
          category: "Keyboards",
        }),
      ),
    ).toBe(
      "price:>=500 && price:<=10000 && avgrating:>=4 && product_category:=`Keyboards`",
    );
  });
});

describe("buildSortBy", () => {
  it("returns undefined for the default (no sort)", () => {
    expect(buildSortBy(parsed())).toBeUndefined();
  });

  it.each([
    ["price_asc", "price:asc"],
    ["price_desc", "price:desc"],
    ["rating_desc", "avgrating:desc"],
    ["popularity_desc", "rating_count:desc"],
  ] as const)("maps %s -> %s", (sort, expected) => {
    expect(buildSortBy(parsed({ sort }))).toBe(expected);
  });
});
