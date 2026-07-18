# Natural-language search via LLM query understanding (Groq)

## Context

Natural-language queries like **"keyboards under 10k"** return *all* keyboard products — the price constraint is ignored. Root cause (confirmed in `src/lib/typesense/search.ts:47-59`): the raw query string is passed verbatim to Typesense hybrid search with **no `filter_by`**, so "under 10k" is treated as more search text and matches nothing meaningful. `price` is already a numeric `float` field and `product_category` is a `facet`, so Typesense can filter/sort on them today — nothing in the index needs to change.

The fix: before searching, run the query through an **LLM via the Groq SDK** to extract structured constraints (price / rating / category / sort intent) plus cleaned search terms, then translate those into a Typesense `filter_by` + `sort_by` deterministically in code. Applies to **full search only** — the instant type-ahead suggestions stay fast and unparsed.

Decisions locked with the user:
- **LLM-only** parsing, using the **Groq SDK** (`groq-sdk`); the user provides the API key.
- **Rate limit the LLM calls to 1 request per 2 seconds** (server-side).
- Support **price, rating, category, and sorting**.
- **Full search only** — `suggestProducts` is left unchanged.

## Approach

The LLM returns **structured constraints**, not raw Typesense syntax. We build the `filter_by`/`sort_by` strings ourselves — this validates values, prevents malformed/injected filter expressions, and keeps the LLM's job to pure understanding. Groq's JSON mode guarantees valid JSON; we still defensively validate every field in code (numbers, category must be in the known list, sort must be a whitelisted enum).

### 1. Dependency + env
- Add `groq-sdk` to `package.json` dependencies.
- Add `GROQ_API_KEY=...` to `.env` (server-side only; never exposed to the browser — search already runs server-side).

### 2. Groq client singleton — `src/lib/groq/client.ts` (new)
- Mirror the `globalThis` singleton idiom in `src/lib/typesense/client.ts` (survives dev hot reload).
- `getGroqClient()` returns `new Groq({ apiKey: process.env.GROQ_API_KEY })`.
- Export a helper indicating whether the key is configured, so the parser can cleanly fall back when it isn't.

### 3. Rate limiter — `src/lib/groq/rate-limiter.ts` (new)
- Enforce **≥ 2000ms between Groq calls** with a **serialized queue** (not just a timestamp check), so concurrent search requests don't all fire at once — they line up and are spaced 2s apart.
- Implementation: a module-level promise chain / `lastRunAt` timestamp on `globalThis`; `schedule(fn)` awaits `max(0, 2000 - (now - lastRunAt))`, then runs `fn`, updating `lastRunAt`. Constant `RATE_LIMIT_MS = 2000`.
- The in-memory parse cache (below) is checked **before** entering the limiter, so repeated queries (e.g. "Load more" pagination on the same query) never consume a rate-limit slot.

### 4. Query parser — `src/lib/query/parse.ts` (new)
- `parseSearchQuery(q, categories): Promise<ParsedQuery>` where
  ```ts
  type ParsedQuery = {
    search_terms: string;              // query with constraint phrases removed
    price_min: number | null;
    price_max: number | null;
    min_rating: number | null;         // 0–5
    category: string | null;           // exact value from `categories`, else null
    sort: "price_asc" | "price_desc" | "rating_desc" | "popularity_desc" | null;
  };
  ```
- Single Groq call routed through the rate limiter: `client.chat.completions.create({ model: "llama-3.3-70b-versatile", messages, response_format: { type: "json_object" }, temperature: 0, max_tokens: 512 })`. Parse `choices[0].message.content` with `JSON.parse`, then **coerce/validate** each field (drop non-numeric prices/ratings, null out any `category` not in `categories`, null out any `sort` outside the enum).
  - Model choice: `llama-3.3-70b-versatile` (fast, strong at extraction on Groq). Easy to swap the model string later.
- **System prompt** states: catalog domain; prices are plain INR rupees so **"10k" = 10000**, "under/below X" → `price_max`, "over/above X" → `price_min`, "between X and Y" → both; ratings are 0–5 (`"4 star and above"`/`"highly rated"` → `min_rating`); map category words to the **exact** value from the provided `categories` list or `null`; sort words (`cheapest`→`price_asc`, `most expensive`→`price_desc`, `best/highly rated`→`rating_desc`, `popular`→`popularity_desc`); `search_terms` is the residual product text with constraint phrases stripped (may be empty). Include the JSON shape and the live `categories` list in the prompt.
- **Resilience:** wrap the network call in a timeout (~3s via `AbortSignal`); on missing key, timeout, or any error, log and return `{ search_terms: q, ...all nulls }` so search degrades to today's behavior rather than failing. (The timeout bounds the request itself; queue-wait from the rate limiter is separate and absorbed by the cache under normal load.)
- **Cache:** module-level `Map<string, ParsedQuery>` keyed by `q.trim().toLowerCase()` (bounded, stored on `globalThis`), checked before the rate limiter.

### 5. Filter/sort builder — `src/lib/typesense/filters.ts` (new)
- `buildFilterBy(parsed, categories)`: join with ` && `:
  - `price_min` → `price:>=<n>`, `price_max` → `price:<=<n>`
  - `min_rating` → `avgrating:>=<n>`
  - `category` (only if it exactly matches a known category) → `` product_category:=`<cat>` `` (backticks for exact match on values containing spaces)
  - returns `undefined` when no constraints.
- `buildSortBy(parsed)`: map the `sort` enum → `price:asc` / `price:desc` / `avgrating:desc` / `rating_count:desc`; else `undefined`.

### 6. Wire into full search — `src/lib/typesense/search.ts` (modify `searchProducts`)
- Add a cached `getProductCategories()` helper: one Typesense search with `q:"*"`, `facet_by:"product_category"`, `per_page:0`, map `facet_counts` → `string[]`; cache on `globalThis`. Feeds both the parser prompt and category validation.
- In `searchProducts`: `const parsed = await parseSearchQuery(q, categories)` → build `filter_by`/`sort_by` → pass to the existing `multiSearch.perform` call.
  - Set `q` to `parsed.search_terms.trim() || "*"`.
  - **Only include `vector_query`/embedding `query_by` when there are real search terms.** For a pure-constraint query (e.g. "under 10k" → empty `search_terms`), use `q:"*"` **without** `vector_query` (there's no text to embed), relying on `filter_by`/`sort_by`. Keep the existing 80/20 hybrid config when `search_terms` is non-empty.
- Return shape (`ProductSearchResponse`) is unchanged, so the API route and frontend need no changes. `suggestProducts` is untouched.

Critical files: `src/lib/typesense/search.ts` (main change), new `src/lib/groq/client.ts`, `src/lib/groq/rate-limiter.ts`, `src/lib/query/parse.ts`, `src/lib/typesense/filters.ts`; `package.json`, `.env`.

## Implementation notes (repo convention)
- Per `AGENTS.md`, this is a modified Next.js 16 — before touching the route/runtime, skim `node_modules/next/dist/docs/` for anything relevant to route handlers. `groq-sdk` requires the **Node.js runtime** (not Edge); `/api/search` already runs on Node by default — confirm during implementation.
- Also save a copy of this plan under the repo's `docs/` folder during implementation (per prior preference to keep plan docs in `docs/`).

## Verification
1. `npm install`; add `GROQ_API_KEY` to `.env`; `npm run dev`.
2. **Price (the bug):** `curl 'http://localhost:3000/api/search?q=keyboards%20under%2010k'` → every result has `price < 10000` and keyboard category; compare against `q=keyboards` to confirm `found` drops.
3. **Rating:** `q=highly rated headphones` → results have `avgrating >= ~4`.
4. **Sort:** `q=cheapest keyboards` → ascending `price`; `q=most expensive monitors` → descending.
5. **Pure constraint:** `q=products under 500` → across categories, all `price < 500` (exercises the `q:"*"` / no-vector path).
6. **Rate limiter:** fire several distinct queries back-to-back (bypassing cache) and confirm from server logs/timing that Groq calls are spaced ≥ 2s apart and results still return.
7. **Fallback:** temporarily unset `GROQ_API_KEY` → search still returns unfiltered results (no 500s); restore key.
8. Optionally drive the real UI with the browser MCP tools to confirm the results grid reflects the constraints end-to-end.
