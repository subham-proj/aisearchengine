import { describe, expect, it } from "vitest";

import { coerceParsedQuery, passthrough } from "@/lib/query/parse";

const CATEGORIES = ["Keyboards", "Headphones", "Mice"];

describe("passthrough", () => {
  it("keeps the raw query and nulls every constraint", () => {
    expect(passthrough("keyboards under 10k")).toEqual({
      search_terms: "keyboards under 10k",
      price_min: null,
      price_max: null,
      min_rating: null,
      category: null,
      sort: null,
    });
  });
});

describe("coerceParsedQuery", () => {
  it("passes through a well-formed object", () => {
    const raw = {
      search_terms: "keyboard",
      price_min: null,
      price_max: 10000,
      min_rating: 4,
      category: "Keyboards",
      sort: "price_asc",
    };
    expect(coerceParsedQuery(raw, "keyboards under 10k", CATEGORIES)).toEqual({
      search_terms: "keyboard",
      price_min: null,
      price_max: 10000,
      min_rating: 4,
      category: "Keyboards",
      sort: "price_asc",
    });
  });

  it("falls back to the raw query when search_terms is missing", () => {
    const result = coerceParsedQuery({}, "keyboards", CATEGORIES);
    expect(result.search_terms).toBe("keyboards");
  });

  it("drops a category that is not in the known list", () => {
    const result = coerceParsedQuery(
      { category: "Gadgets" },
      "gadgets",
      CATEGORIES,
    );
    expect(result.category).toBeNull();
  });

  it("drops an unknown sort value", () => {
    const result = coerceParsedQuery({ sort: "relevance" }, "x", CATEGORIES);
    expect(result.sort).toBeNull();
  });

  it("clamps min_rating into the 0–5 range", () => {
    expect(coerceParsedQuery({ min_rating: 9 }, "x", CATEGORIES).min_rating).toBe(
      5,
    );
    expect(
      coerceParsedQuery({ min_rating: -3 }, "x", CATEGORIES).min_rating,
    ).toBe(0);
  });

  it("rejects non-numeric / non-finite prices", () => {
    const result = coerceParsedQuery(
      { price_min: "cheap", price_max: Infinity },
      "x",
      CATEGORIES,
    );
    expect(result.price_min).toBeNull();
    expect(result.price_max).toBeNull();
  });

  it("drops negative prices", () => {
    const result = coerceParsedQuery({ price_min: -100 }, "x", CATEGORIES);
    expect(result.price_min).toBeNull();
  });

  it("swaps an inverted price range", () => {
    const result = coerceParsedQuery(
      { price_min: 10000, price_max: 500 },
      "x",
      CATEGORIES,
    );
    expect(result.price_min).toBe(500);
    expect(result.price_max).toBe(10000);
  });

  it("tolerates null / non-object input", () => {
    expect(coerceParsedQuery(null, "keyboards", CATEGORIES)).toEqual(
      passthrough("keyboards"),
    );
  });
});
