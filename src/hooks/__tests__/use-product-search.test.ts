// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useProductSearch } from "@/hooks/use-product-search";

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: async () => body,
  } as unknown as Response;
}

function pageFor(url: string): string {
  return new URL(url, "http://localhost").searchParams.get("page") ?? "1";
}

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useProductSearch", () => {
  it("stays idle for an empty query and never fetches", () => {
    const { result } = renderHook(() => useProductSearch(""));
    expect(result.current.status).toBe("idle");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fetches page 1 and reports success", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ results: [{ product_id: "1" }], found: 1 }),
    );
    const { result } = renderHook(() => useProductSearch("mouse"));

    await waitFor(() => expect(result.current.status).toBe("success"));
    expect(result.current.results).toHaveLength(1);
    expect(result.current.hasMore).toBe(false);
  });

  it("surfaces the server error message", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "nope" }, false, 502));
    const { result } = renderHook(() => useProductSearch("mouse"));

    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.message).toBe("nope");
  });

  it("appends the next page via loadMore", async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        pageFor(url) === "1"
          ? jsonResponse({ results: [{ product_id: "1" }], found: 2 })
          : jsonResponse({ results: [{ product_id: "2" }], found: 2 }),
      ),
    );

    const { result } = renderHook(() => useProductSearch("mouse"));
    await waitFor(() => expect(result.current.status).toBe("success"));
    expect(result.current.hasMore).toBe(true);

    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.results).toHaveLength(2));
    expect(result.current.hasMore).toBe(false);
  });
});
