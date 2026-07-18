import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  EMBEDDING_MODEL,
  PRODUCTS_COLLECTION,
  getTypesenseClient,
} from "@/lib/typesense/client";

const globalForTypesense = globalThis as unknown as {
  __typesenseClient?: unknown;
  __typesenseAdminClient?: unknown;
};

const saved = {
  host: process.env.TYPESENSE_HOST,
  key: process.env.TYPESENSE_API_KEY,
};

beforeEach(() => {
  globalForTypesense.__typesenseClient = undefined;
  globalForTypesense.__typesenseAdminClient = undefined;
});

afterEach(() => {
  process.env.TYPESENSE_HOST = saved.host;
  process.env.TYPESENSE_API_KEY = saved.key;
  globalForTypesense.__typesenseClient = undefined;
});

describe("config defaults", () => {
  it("exposes sensible defaults", () => {
    expect(PRODUCTS_COLLECTION.length).toBeGreaterThan(0);
    expect(EMBEDDING_MODEL).toContain("/");
  });
});

describe("getTypesenseClient", () => {
  it("throws when a required env var is missing", () => {
    delete process.env.TYPESENSE_HOST;
    expect(() => getTypesenseClient()).toThrow(/TYPESENSE_HOST/);
  });

  it("builds and memoizes a client when configured", () => {
    process.env.TYPESENSE_HOST = "localhost";
    process.env.TYPESENSE_API_KEY = "key";
    const a = getTypesenseClient();
    const b = getTypesenseClient();
    expect(a).toBe(b);
  });
});
