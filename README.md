# AI Search Engine

A natural-language product search built on **hybrid (keyword + semantic) retrieval**. Type a plain-English shopping query — _"gaming laptop under 80k with good reviews"_ — and an LLM extracts the structured constraints (price, rating, category, sort) while Typesense does the actual retrieval, blending lexical matching with vector similarity.

The catalog ships with **1,000 sample products**. The stack is a single Next.js app: a React frontend, a set of server-side API routes, and thin, well-typed integration layers over Typesense and Groq.

---

## How it works

```
                 ┌──────────────────────────────────────────────────────────┐
                 │                    Next.js App (single process)           │
   Browser       │                                                          │
 ┌─────────┐     │   ┌───────────────┐        ┌──────────────────────────┐  │
 │ Search  │ GET │   │ /api/search   │        │  Query understanding      │  │
 │   UI    ├────►│──►│  route        ├───────►│  parseSearchQuery()       │  │
 │ (React) │◄────│   │               │        │  → Groq LLM (JSON output) │  │
 └─────────┘     │   └──────┬────────┘        └──────────────────────────┘  │
                 │          │                    returns structured filters   │
                 │          │ filter_by / sort_by / residual keywords         │
                 │          ▼                                                 │
                 │   ┌────────────────────────────────────────────────────┐  │
                 │   │  Typesense multi_search (80% keyword / 20% vector)  │  │
                 │   └────────────────────────────────────────────────────┘  │
                 └──────────────────────────────────────────────────────────┘
                                        │
                                        ▼
                            ┌───────────────────────┐
                            │  Typesense server      │
                            │  products collection   │
                            │  + ts/all-MiniLM-L12-v2│
                            │    auto-embeddings     │
                            └───────────────────────┘
```

A single search request flows like this:

1. **The UI** submits the raw query to `GET /api/search?q=...` (only on explicit submit — not per keystroke).
2. **Query understanding** (`src/lib/query/parse.ts`) sends the query to a **Groq**-hosted LLM, which returns a strict JSON object of constraints: `price_min`, `price_max`, `min_rating`, `category`, `sort`, and the residual `search_terms`. This step is cached, rate-limited, and has a hard deadline — any failure falls back to plain unfiltered search so results are never blocked on the LLM.
3. **Filter/sort assembly** (`src/lib/typesense/filters.ts`) deterministically turns those validated constraints into a Typesense `filter_by` / `sort_by` string. The LLM never writes query syntax directly; code does, from validated values.
4. **Retrieval** (`src/lib/typesense/search.ts`) runs a Typesense `multi_search`. The residual keywords drive **hybrid search** — 80% keyword, 20% semantic vector — against a collection whose embeddings are generated server-side by Typesense. Pure-constraint queries (e.g. _"under 10k"_) match all documents with `*` and skip the vector query entirely.
5. **Results** are paginated at 10/page and streamed back to the UI, which supports "Load more".

---

## Tech stack & integrations

| Layer | Technology | Version | Role |
|-------|-----------|---------|------|
| Framework | [Next.js](https://nextjs.org) (App Router) | 16.2.10 | Full-stack React framework — UI, API routes, server-only secrets |
| UI runtime | [React](https://react.dev) | 19.2.4 | Component model, client hooks |
| Language | [TypeScript](https://www.typescriptlang.org) | 5.x | End-to-end typing, `@/*` path alias |
| Search engine | [Typesense](https://typesense.org) (`typesense` JS client) | server + client 3.0.6 | Keyword + vector retrieval, faceting, filtering |
| Embeddings | Typesense built-in `ts/all-MiniLM-L12-v2` | — | Server-side auto-embedding for semantic search |
| LLM | [Groq](https://groq.com) (`groq-sdk`) | 1.3.0 | Natural-language → structured query constraints |
| LLM model | `llama-3.3-70b-versatile` (default, overridable) | — | Fast instruction-following for JSON extraction |
| Styling | [Tailwind CSS](https://tailwindcss.com) v4 (`@tailwindcss/postcss`) | 4.x | Utility-first styling via PostCSS |
| Components | [shadcn](https://ui.shadcn.com) (`base-nova` style) on [Base UI](https://base-ui.com) | shadcn 4.13, Base UI 1.6 | Accessible primitives (Button, Card, Input, Badge, Skeleton) |
| Icons | [lucide-react](https://lucide.dev) | 1.25 | Icon set |
| Utilities | `clsx`, `tailwind-merge`, `class-variance-authority`, `tw-animate-css` | — | Class composition, variants, animations |
| Fonts | `next/font/google` — Inter + Geist Mono | — | Self-hosted, optimized web fonts |
| Testing | [Vitest](https://vitest.dev) 4 + Testing Library + jsdom | — | Unit, component, and hook tests |

### Why these choices

- **Typesense over a vanilla vector DB.** Typesense does hybrid search in a single query — you get typo-tolerant keyword matching _and_ vector similarity, fused by a tunable `alpha`, with no separate embedding pipeline to run. Embeddings are generated **server-side** by Typesense's built-in `ts/all-MiniLM-L12-v2` model on import and at query time, so there is no embedding API to call, key to manage, or vector to store client-side.
- **Groq for query understanding, not retrieval.** The LLM's only job is to convert fuzzy human phrasing into a small validated JSON object. It never sees the catalog and never generates database syntax — that keeps it fast, cheap, and safe. Groq's low-latency inference matters because this call sits on the search hot path.
- **Defensive by default.** Every external dependency degrades gracefully: no Groq key → plain search; Groq timeout/bad JSON → plain search; Typesense category fetch fails → search still runs without category mapping.

---

## Integration details

### 1. Typesense (retrieval)

- **Client** (`src/lib/typesense/client.ts`): two singleton clients cached on `globalThis` (surviving Next.js dev hot reloads):
  - a **search client** with a short 5s timeout for the hot path, and
  - an **admin client** with a 120s timeout for schema operations (the first embedding-collection create triggers an on-demand model download on the server).
- **Schema** (`src/lib/typesense/schema.ts`): the `products` collection. The `embedding` field is an **auto-embedding** `float[]` derived `from` `product_name`, `description`, and `product_category`. `default_sorting_field` is `rating_count`.
- **Field names** (`src/lib/typesense/fields.ts`): centralized constants so schema, queries, and filters never drift on a raw string. Defines the `query_by` sets for hybrid vs. keyword-only search.
- **Search** (`src/lib/typesense/search.ts`): builds the `multi_search` request, blends in the `vector_query` only when there are real keywords to embed, excludes the large `embedding` field from responses, and caches the distinct category list (fetched via a facet query) that feeds the LLM parser.
- **Filters** (`src/lib/typesense/filters.ts`): assembles `filter_by` (`price`, `avgrating`, exact-match `product_category`) and `sort_by` from already-validated constraints.

### 2. Groq (query understanding)

- **Client** (`src/lib/groq/client.ts`): singleton `groq-sdk` client, 4s timeout, 1 retry (deliberately low — it's on the hot path and has its own fallback). `isGroqConfigured()` lets callers gate on a missing key.
- **Rate limiter** (`src/lib/groq/rate-limiter.ts`): a serialized, per-process queue guaranteeing at least one call per `GROQ_RATE_LIMIT_MS` (default 2s). Concurrent searches queue rather than burst. State lives on `globalThis`.
- **Parser** (`src/lib/query/parse.ts`): the orchestration layer. Sends the query with a strict system prompt and `response_format: { type: "json_object" }`, then **validates** the raw JSON into a `ParsedQuery` (`coerceParsedQuery`) — clamping ratings to 0–5, verifying the category against the known list, swapping inverted price ranges, and dropping anything malformed. Results are cached per normalized query (bounded to 500 entries) and wrapped in a hard `GROQ_PARSE_DEADLINE_MS` deadline so a saturated queue can never hang a request.

### 3. API routes (`src/app/api`)

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/search` | `GET` | Full product search. Validates/clamps `q` (≤256 chars) and `page` (≤100); proxies to Typesense server-side so the API key never reaches the browser. |
| `/api/collections` | `POST` | Idempotently provisions the products collection (with the embedding field). Returns `409` if it already exists. |
| `/api/health` | `GET` | Three-stage smoke test: connectivity → auth → collection presence + document count. Returns `503` on outage, `degraded` if reachable but unseeded. |

### 4. Frontend (`src/app`, `src/components`, `src/hooks`)

- **`SearchExperience`** orchestrates a controlled input separate from the submitted query, so results only refresh on an explicit submit (Enter or the button).
- **`useProductSearch`** (`src/hooks/use-product-search.ts`): fetches page 1 on query change, exposes `loadMore()` for pagination, and **aborts superseded requests** to avoid stale-result races (StrictMode-safe).
- **`SearchResults`** renders the full state machine: idle (with example queries) / loading (skeletons) / error / empty / results grid.
- **UI primitives** (`src/components/ui`) are shadcn components (`base-nova` style, Base UI under the hood): `Button`, `Card`, `Input`, `Badge`, `Skeleton`.

### 5. Seeding (`scripts/seed-typesense.mjs`)

A standalone Node script that creates the collection if needed and upserts every product from `products.jsonl` in batches of 100. Embeddings are generated server-side during import, so the **first run is slow** (model download). It's `upsert`-based, so it's safe to re-run.

---

## Getting started

### Prerequisites

- **Node.js 20+** (developed on v22)
- A running **Typesense** instance (self-hosted or [Typesense Cloud](https://cloud.typesense.org))
- A **Groq API key** ([console.groq.com](https://console.groq.com)) — _optional_; without it, search still works as plain keyword + semantic search, just without natural-language constraint parsing.

### 1. Install

```bash
npm install
```

### 2. Configure environment

Create a `.env` file in the project root:

```bash
# --- Typesense (required) ---
TYPESENSE_HOST=localhost
TYPESENSE_PORT=8108
TYPESENSE_PROTOCOL=http
TYPESENSE_API_KEY=your-typesense-admin-key

# --- Groq (optional — enables natural-language parsing) ---
GROQ_API_KEY=your-groq-key
```

<details>
<summary>All supported environment variables</summary>

| Variable | Default | Description |
|----------|---------|-------------|
| `TYPESENSE_HOST` | _(required)_ | Typesense host |
| `TYPESENSE_API_KEY` | _(required)_ | Typesense admin API key |
| `TYPESENSE_PORT` | `80` | Typesense port |
| `TYPESENSE_PROTOCOL` | `http` | `http` or `https` |
| `TYPESENSE_COLLECTION_NAME` | `products` | Collection name |
| `TYPESENSE_EMBEDDING_MODEL` | `ts/all-MiniLM-L12-v2` | Built-in embedding model |
| `GROQ_API_KEY` | — | Enables LLM query understanding |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` | Groq model for parsing |
| `GROQ_RATE_LIMIT_MS` | `2000` | Min spacing between Groq calls |
| `GROQ_REQUEST_TIMEOUT_MS` | `3000` | Per-request Groq timeout |
| `GROQ_PARSE_DEADLINE_MS` | `8000` | Hard ceiling on the whole parse |

</details>

### 3. Provision & seed the catalog

Create the collection and load the 1,000 sample products (embeddings are generated server-side):

```bash
npm run seed:typesense
```

> The first run downloads the embedding model onto the Typesense server and can take a minute or two.

### 4. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Check backend health any time at [http://localhost:3000/api/health](http://localhost:3000/api/health).

---

## Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start the Next.js dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint (`eslint-config-next`) |
| `npm run test` | Run the Vitest suite once |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:coverage` | Run tests with a v8 coverage report |
| `npm run seed:typesense` | Create + seed the Typesense collection |

---

## Testing

Tests live next to the code they cover in `__tests__` folders and run on **Vitest 4**. The config (`vitest.config.ts`) defaults to a `node` environment; component and hook tests opt into `jsdom` via a `// @vitest-environment jsdom` docblock. Coverage is enforced with thresholds (80% statements/lines, 70% functions/branches) and excludes tests and type-only modules.

Suites cover the trust boundaries and integration seams specifically: LLM output validation (`coerceParsedQuery`), the rate limiter's spacing guarantees, filter/sort string assembly, the search request shape, the API routes (including error paths), and the React components/hooks.

```bash
npm run test           # once
npm run test:coverage  # with coverage
```

---

## Project structure

```
src/
├── app/
│   ├── api/
│   │   ├── search/route.ts        # GET  /api/search   — full product search
│   │   ├── collections/route.ts   # POST /api/collections — provision schema
│   │   └── health/route.ts        # GET  /api/health   — backend smoke test
│   ├── layout.tsx                 # Root layout, fonts, metadata
│   ├── page.tsx                   # Home → SearchExperience
│   └── globals.css                # Tailwind v4 + design tokens
├── components/
│   ├── search/                    # SearchBar, SearchResults, ProductCard, …
│   └── ui/                        # shadcn primitives (Button, Card, Input, …)
├── hooks/
│   └── use-product-search.ts      # Fetch + pagination + request cancellation
├── lib/
│   ├── groq/                      # client, rate-limiter
│   ├── query/parse.ts             # NL → structured constraints (the LLM boundary)
│   ├── typesense/                 # client, schema, fields, filters, search
│   └── utils.ts                   # cn() class helper
└── types/product.ts               # Shared document / response types
scripts/seed-typesense.mjs         # Collection provisioning + data import
products.jsonl                     # 1,000 sample products
```

---

## Design notes & trade-offs

- **The LLM is a translator, not a query engine.** It emits validated JSON; Typesense syntax is built in code from that JSON. This keeps the model out of the injection path and makes its output easy to test.
- **Never block on the LLM.** Missing key, timeout, saturated rate-limit queue, or malformed JSON all fall back to plain hybrid search. The parse also has a hard deadline independent of the per-request timeout.
- **Per-process rate limiting.** The Groq rate limiter and caches live on `globalThis` — correct for a single Node server, and intentionally out of scope for coordinating across multiple serverless instances.
- **Secrets stay server-side.** All Typesense and Groq calls happen in API routes / server modules; no keys reach the browser.

> **Note on Next.js:** this project pins Next.js 16 and its App Router conventions. See `AGENTS.md` — when changing framework-level code, consult the bundled docs in `node_modules/next/dist/docs/` rather than assuming older API shapes.
</content>
</invoke>
