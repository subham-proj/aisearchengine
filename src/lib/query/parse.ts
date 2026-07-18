import { GROQ_MODEL, getGroqClient, isGroqConfigured } from "@/lib/groq/client";
import { scheduleRateLimited } from "@/lib/groq/rate-limiter";

/** The four sort intents we translate into a Typesense `sort_by`. */
export type SortIntent =
  | "price_asc"
  | "price_desc"
  | "rating_desc"
  | "popularity_desc";

const SORT_VALUES: readonly SortIntent[] = [
  "price_asc",
  "price_desc",
  "rating_desc",
  "popularity_desc",
];

/**
 * Structured constraints extracted from a natural-language query. The LLM's
 * only job is to produce this; the Typesense filter/sort strings are built from
 * it deterministically in code (see `@/lib/typesense/filters`).
 */
export interface ParsedQuery {
  /** Residual product keywords with constraint phrases stripped. May be empty. */
  search_terms: string;
  price_min: number | null;
  price_max: number | null;
  /** Minimum average rating, 0–5. */
  min_rating: number | null;
  /** Exact value from the known category list, else null. */
  category: string | null;
  sort: SortIntent | null;
}

/** Timeout for the Groq request itself (queue wait from the rate limiter is separate). */
const REQUEST_TIMEOUT_MS = 3000;
const CACHE_LIMIT = 500;

const globalForParse = globalThis as unknown as {
  __queryParseCache?: Map<string, ParsedQuery>;
};

function cache(): Map<string, ParsedQuery> {
  if (!globalForParse.__queryParseCache) {
    globalForParse.__queryParseCache = new Map();
  }
  return globalForParse.__queryParseCache;
}

/** The no-op parse used when the LLM is unavailable or errors: plain search, no filters. */
function passthrough(q: string): ParsedQuery {
  return {
    search_terms: q,
    price_min: null,
    price_max: null,
    min_rating: null,
    category: null,
    sort: null,
  };
}

function systemPrompt(categories: string[]): string {
  return [
    "You extract structured search filters from a shopping query for an electronics/products catalog.",
    "Return ONLY a JSON object with these keys:",
    '  search_terms (string): the product keywords with price/rating/sort phrases removed. May be "".',
    "  price_min (number|null), price_max (number|null): prices are plain Indian Rupees.",
    '    "10k" means 10000, "1.5k" means 1500. "under"/"below"/"less than" -> price_max.',
    '    "over"/"above"/"more than" -> price_min. "between X and Y" -> both.',
    "  min_rating (number|null): a 0-5 rating floor.",
    '    "4 star and above"/"4+ stars" -> 4. "highly rated"/"well rated"/"good reviews" -> 4.',
    "  category (string|null): MUST be one of the exact strings in the category list below, or null.",
    "    Map plural/casual words to the matching category (e.g. \"keyboards\" -> the keyboards category).",
    "  sort (string|null): one of price_asc, price_desc, rating_desc, popularity_desc, or null.",
    '    "cheapest"/"lowest price" -> price_asc. "most expensive"/"premium" -> price_desc.',
    '    "best rated"/"top rated" -> rating_desc. "popular"/"best selling" -> popularity_desc.',
    "",
    "Set a field to null when the query does not mention it. Do not invent constraints.",
    "",
    "Category list:",
    JSON.stringify(categories),
  ].join("\n");
}

function coerceNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Validates the raw LLM JSON into a ParsedQuery, dropping anything malformed or out of range. */
function coerce(
  raw: unknown,
  q: string,
  categories: string[],
): ParsedQuery {
  const obj = (raw ?? {}) as Record<string, unknown>;

  const search_terms =
    typeof obj.search_terms === "string" ? obj.search_terms : q;

  const min_rating = coerceNumber(obj.min_rating);
  const category =
    typeof obj.category === "string" && categories.includes(obj.category)
      ? obj.category
      : null;
  const sort =
    typeof obj.sort === "string" && SORT_VALUES.includes(obj.sort as SortIntent)
      ? (obj.sort as SortIntent)
      : null;

  return {
    search_terms,
    price_min: coerceNumber(obj.price_min),
    price_max: coerceNumber(obj.price_max),
    min_rating: min_rating === null ? null : Math.max(0, Math.min(5, min_rating)),
    category,
    sort,
  };
}

/**
 * Turns a natural-language query into structured search constraints via Groq.
 * Cached per normalized query, rate-limited (see `scheduleRateLimited`), and
 * defensive: any failure (missing key, timeout, bad JSON) falls back to plain
 * unfiltered search so results are never blocked on the LLM.
 */
export async function parseSearchQuery(
  q: string,
  categories: string[],
): Promise<ParsedQuery> {
  const key = q.trim().toLowerCase();
  if (!key) return passthrough(q);

  const cached = cache().get(key);
  if (cached) return cached;

  if (!isGroqConfigured()) return passthrough(q);

  try {
    const parsed = await scheduleRateLimited(async () => {
      const client = getGroqClient();
      const completion = await client.chat.completions.create(
        {
          model: GROQ_MODEL,
          temperature: 0,
          max_tokens: 512,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt(categories) },
            { role: "user", content: q },
          ],
        },
        { timeout: REQUEST_TIMEOUT_MS },
      );

      const content = completion.choices[0]?.message?.content ?? "{}";
      return coerce(JSON.parse(content), q, categories);
    });

    const store = cache();
    if (store.size >= CACHE_LIMIT) {
      // Simple bound: drop the oldest inserted entry.
      const oldest = store.keys().next().value;
      if (oldest !== undefined) store.delete(oldest);
    }
    store.set(key, parsed);
    return parsed;
  } catch (error) {
    console.error("Groq query parse failed; falling back to plain search", error);
    return passthrough(q);
  }
}
