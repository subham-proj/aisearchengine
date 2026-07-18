import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

vi.mock("@/lib/typesense/search", () => ({ searchProducts: vi.fn() }));

import { GET } from "@/app/api/search/route";
import { searchProducts } from "@/lib/typesense/search";

function req(queryString: string): NextRequest {
  return {
    nextUrl: new URL(`http://localhost/api/search${queryString}`),
  } as unknown as NextRequest;
}

const OK_RESPONSE = {
  query: "mouse",
  page: 1,
  per_page: 10,
  found: 1,
  results: [],
};

beforeEach(() => {
  vi.mocked(searchProducts).mockReset();
  vi.mocked(searchProducts).mockResolvedValue(OK_RESPONSE);
});

describe("GET /api/search", () => {
  it("400s when q is missing", async () => {
    const res = await GET(req(""));
    expect(res.status).toBe(400);
    expect(searchProducts).not.toHaveBeenCalled();
  });

  it("400s when q exceeds the max length", async () => {
    const res = await GET(req(`?q=${"a".repeat(300)}`));
    expect(res.status).toBe(400);
    expect(searchProducts).not.toHaveBeenCalled();
  });

  it("returns 200 with the search payload", async () => {
    const res = await GET(req("?q=mouse"));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual(OK_RESPONSE);
    expect(searchProducts).toHaveBeenCalledWith({ q: "mouse", page: 1 });
  });

  it("clamps page to the maximum", async () => {
    await GET(req("?q=mouse&page=99999"));
    expect(searchProducts).toHaveBeenCalledWith({ q: "mouse", page: 100 });
  });

  it("502s when the search backend throws", async () => {
    vi.mocked(searchProducts).mockRejectedValue(new Error("boom"));
    const res = await GET(req("?q=mouse"));
    expect(res.status).toBe(502);
  });
});
