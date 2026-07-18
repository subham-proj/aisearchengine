import { beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.fn();

vi.mock("@/lib/groq/client", () => ({
  isGroqConfigured: vi.fn(() => true),
  GROQ_MODEL: "test-model",
  getGroqClient: () => ({ chat: { completions: { create } } }),
}));

import { isGroqConfigured } from "@/lib/groq/client";
import { resetRateLimiter } from "@/lib/groq/rate-limiter";
import { parseSearchQuery } from "@/lib/query/parse";

const CATS = ["Keyboards", "Headphones"];
const globalForParse = globalThis as unknown as {
  __queryParseCache?: unknown;
};

/** Wrap an object as a Groq chat completion response. */
function completion(content: string) {
  return { choices: [{ message: { content } }] };
}

beforeEach(() => {
  create.mockReset();
  vi.mocked(isGroqConfigured).mockReturnValue(true);
  resetRateLimiter();
  globalForParse.__queryParseCache = undefined;
  process.env.GROQ_RATE_LIMIT_MS = "1";
  process.env.GROQ_PARSE_DEADLINE_MS = "1000";
  process.env.GROQ_REQUEST_TIMEOUT_MS = "1000";
});

describe("parseSearchQuery", () => {
  it("returns coerced constraints from the model response", async () => {
    create.mockResolvedValue(
      completion(
        JSON.stringify({
          search_terms: "keyboard",
          price_max: 10000,
          category: "Keyboards",
          sort: "price_asc",
        }),
      ),
    );

    const result = await parseSearchQuery("keyboards under 10k", CATS);
    expect(result).toMatchObject({
      search_terms: "keyboard",
      price_max: 10000,
      category: "Keyboards",
      sort: "price_asc",
    });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("caches by normalized query (no second model call)", async () => {
    create.mockResolvedValue(completion(JSON.stringify({ search_terms: "x" })));
    await parseSearchQuery("Mouse", CATS);
    await parseSearchQuery("  mouse ", CATS);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("falls back to plain search on invalid JSON", async () => {
    create.mockResolvedValue(completion("not-json"));
    const result = await parseSearchQuery("mice", CATS);
    expect(result).toEqual({
      search_terms: "mice",
      price_min: null,
      price_max: null,
      min_rating: null,
      category: null,
      sort: null,
    });
  });

  it("falls back to plain search when the request errors", async () => {
    create.mockRejectedValue(new Error("network"));
    const result = await parseSearchQuery("headphones", CATS);
    expect(result.search_terms).toBe("headphones");
    expect(result.category).toBeNull();
  });

  it("falls back to plain search when the deadline is exceeded", async () => {
    process.env.GROQ_PARSE_DEADLINE_MS = "40";
    create.mockReturnValue(new Promise(() => {})); // never resolves
    const result = await parseSearchQuery("slow query", CATS);
    expect(result.search_terms).toBe("slow query");
  });

  it("skips the model when Groq is not configured", async () => {
    vi.mocked(isGroqConfigured).mockReturnValue(false);
    const result = await parseSearchQuery("keyboards", CATS);
    expect(result.search_terms).toBe("keyboards");
    expect(create).not.toHaveBeenCalled();
  });

  it("short-circuits an empty query without calling the model", async () => {
    const result = await parseSearchQuery("   ", CATS);
    expect(result.search_terms).toBe("   ");
    expect(create).not.toHaveBeenCalled();
  });
});
