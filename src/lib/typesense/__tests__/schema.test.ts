import { beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.fn(() => Promise.resolve({ name: "products" }));

vi.mock("@/lib/typesense/client", () => ({
  PRODUCTS_COLLECTION: "products",
  EMBEDDING_MODEL: "ts/all-MiniLM-L12-v2",
  getTypesenseAdminClient: () => ({ collections: () => ({ create }) }),
}));

import {
  PRODUCTS_SCHEMA,
  createProductsCollection,
} from "@/lib/typesense/schema";

beforeEach(() => {
  create.mockClear();
});

describe("PRODUCTS_SCHEMA", () => {
  it("declares price as a filterable float and sorts by rating_count", () => {
    const price = PRODUCTS_SCHEMA.fields?.find((f) => f.name === "price");
    expect(price?.type).toBe("float");
    expect(PRODUCTS_SCHEMA.default_sorting_field).toBe("rating_count");
  });

  it("facets on product_category and embeds from the source fields", () => {
    const category = PRODUCTS_SCHEMA.fields?.find(
      (f) => f.name === "product_category",
    );
    expect(category?.facet).toBe(true);

    const embedding = PRODUCTS_SCHEMA.fields?.find(
      (f) => f.name === "embedding",
    ) as { embed?: { from?: string[] } } | undefined;
    expect(embedding?.embed?.from).toEqual([
      "product_name",
      "description",
      "product_category",
    ]);
  });
});

describe("createProductsCollection", () => {
  it("creates the collection via the admin client", async () => {
    await createProductsCollection();
    expect(create).toHaveBeenCalledWith(PRODUCTS_SCHEMA);
  });
});
