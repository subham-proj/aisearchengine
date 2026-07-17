# Typesense-Powered Search — Implementation Plan

## Context

AISearchEngine is a fresh Next.js 16 / React 19 / Tailwind v4 app with only `shadcn init` run so far (a single `Button` component, `base-nova` style). The goal is to wire it up to an already-running Typesense instance (`http://typesense.subhamsingh.in`, admin API key already in `.env`) and build a product search experience: a debounced search bar, shimmer-loading result cards, and a real end-to-end `/api/search` proxy — plus a `/api/health` route to verify Typesense connectivity/auth/collection state. A `products.jsonl` (1000 sample product records) was provided as the reference schema for what's being searched.

Confirmed with the user:
- Build **both** `/api/health` and `/api/search` now (not deferred) — search bar + cards should work end-to-end with live data.
- Schema comes from `products.jsonl`: `product_id`, `product_name`, `product_image`, `product_category`, `description`, `price`, `avgrating`, `rating_count`.
- The API key is an **admin/full-access key** — it must stay server-side only, proxied through Next.js Route Handlers, never exposed to the browser (no `NEXT_PUBLIC_` prefix).

This project's `AGENTS.md` warns the installed Next.js has breaking changes from "the Next.js you know." Verified via `node_modules/next/dist/docs/`: it's genuinely Next.js 16.2.10 with real conventions intact (Route Handlers still use `export async function GET(request)` in `route.ts`), but with some real differences to respect: Route Handlers are **not cached by default**, `middleware.ts` is renamed to `proxy.ts` (not needed here), and dynamic `ctx.params` must be awaited (not relevant since our routes have no dynamic segments).

## Pre-flight (user/operator step, not code)

SSL is **not** enabled on the Typesense host yet, so the app talks to it over plain **HTTP** for now (to be switched to HTTPS later). Confirm reachability and fill into `.env`:
```bash
curl -sS http://typesense.subhamsingh.in/health   # confirms reachability over HTTP
curl -sS -H "X-TYPESENSE-API-KEY: $TYPESENSE_API_KEY" http://typesense.subhamsingh.in/collections   # confirms collection name + doc count
```
Defaults (`http`/`80`, collection `products`) are used below pending this check.

## New environment variables (`.env`)

```
TYPESENSE_API_KEY=<already present, unchanged>
TYPESENSE_HOST=typesense.subhamsingh.in
TYPESENSE_PORT=80
TYPESENSE_PROTOCOL=http
TYPESENSE_COLLECTION_NAME=products
TYPESENSE_EMBEDDING_MODEL=ts/all-MiniLM-L12-v2
```
All read server-side only via `process.env.X` inside Route Handlers — no `NEXT_PUBLIC_` prefix. **Note:** protocol is `http`/port `80` because SSL isn't enabled yet; once TLS is configured on the host, flip these to `https`/`443` — no code change needed since they're env-driven.

## New dependency

```bash
npm install typesense
```
Official JS/TS client, ships its own types. No `swr`/`react-query`/`dotenv` needed — kept lightweight with a hand-rolled debounce hook + `fetch`.

## Directory tree of new/changed files

```
src/
├── app/
│   ├── page.tsx                          (edit: render <SearchExperience /> instead of boilerplate)
│   └── api/
│       ├── health/route.ts               (new — GET connectivity/auth/collection check)
│       ├── collections/route.ts          (new — POST create products collection w/ auto-embedding)
│       └── search/route.ts               (new — GET search proxy)
├── components/
│   ├── ui/ card.tsx, input.tsx, badge.tsx, skeleton.tsx   (new, via `npx shadcn@latest add ...`)
│   └── search/
│       ├── search-experience.tsx         (new — client orchestrator)
│       ├── search-bar.tsx                (new — controlled debounced input UI)
│       ├── product-card.tsx              (new — one result card)
│       ├── product-card-skeleton.tsx     (new — shimmer loading placeholder)
│       └── search-results.tsx            (new — idle/loading/empty/error/success renderer)
├── hooks/
│   ├── use-debounce.ts                   (new — generic debounced-value hook)
│   └── use-product-search.ts             (new — debounce + fetch + AbortController)
├── lib/typesense/
│   ├── client.ts                         (new — singleton client + collection name)
│   ├── schema.ts                         (new — collection schema, for docs/seed script)
│   └── search.ts                         (new — searchProducts() used by the API route)
└── types/product.ts                      (new — ProductDocument / ProductSearchResponse types)
scripts/seed-typesense.mjs                (new, optional — manual collection create + jsonl import)
.env                                      (edit: add TYPESENSE_HOST/PORT/PROTOCOL/COLLECTION_NAME)
package.json                              (edit: add "typesense" dep, optional "seed:typesense" script)
```

## Typesense client — `src/lib/typesense/client.ts` (singleton)

**Singleton pattern** — the client is instantiated exactly once and reused for the whole server process. It is created lazily on first access and cached across dev-mode hot reloads via a `globalThis` slot, so Fast Refresh / Turbopack module reloads never spawn a second client:

```ts
import Typesense from "typesense";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

// Cache the single instance on globalThis so Next.js dev hot-reload reuses it.
const globalForTypesense = globalThis as unknown as {
  __typesenseClient?: Typesense.Client;
};

export function getTypesenseClient(): Typesense.Client {
  if (!globalForTypesense.__typesenseClient) {
    globalForTypesense.__typesenseClient = new Typesense.Client({
      nodes: [{
        host: requiredEnv("TYPESENSE_HOST"),
        port: Number(process.env.TYPESENSE_PORT ?? 80),
        protocol: process.env.TYPESENSE_PROTOCOL ?? "http",
      }],
      apiKey: requiredEnv("TYPESENSE_API_KEY"),
      connectionTimeoutSeconds: 5,
    });
  }
  return globalForTypesense.__typesenseClient;
}

export const PRODUCTS_COLLECTION = process.env.TYPESENSE_COLLECTION_NAME ?? "products";
export const EMBEDDING_MODEL = process.env.TYPESENSE_EMBEDDING_MODEL ?? "ts/all-MiniLM-L12-v2";
```
The `globalThis` guard is the canonical Next.js singleton idiom — it guarantees a single instance even though modules re-evaluate on every hot reload in `next dev` (a plain module-level `let` would reset on reload). `requiredEnv()` throws immediately on a missing var so misconfiguration surfaces clearly at request time rather than as an opaque network error. Defaults are `http`/`80` to match the current no-SSL setup.

## Shared types — `src/types/product.ts`

```ts
export interface ProductDocument {
  product_id: string; product_name: string; product_image: string;
  product_category: string; description: string; price: number;
  avgrating: number; rating_count: number;
}
export interface ProductSearchResponse {
  query: string; page: number; per_page: number; found: number; results: ProductDocument[];
}
```
Single source of truth imported by both `search/route.ts` and the client hook.

## Collection schema with auto-embedding — `src/lib/typesense/schema.ts`

Exports the collection definition, including an **auto-embedding field** so Typesense generates semantic vectors server-side using the built-in `ts/all-MiniLM-L12-v2` model. On import, Typesense embeds the `from` source fields automatically (no client-side embedding calls needed); the same model then embeds the query at search time, enabling semantic + hybrid search.

```ts
import type { CollectionCreateSchema } from "typesense/lib/Typesense/Collections";
import { PRODUCTS_COLLECTION, EMBEDDING_MODEL } from "@/lib/typesense/client";

export const PRODUCTS_SCHEMA: CollectionCreateSchema = {
  name: PRODUCTS_COLLECTION,
  fields: [
    { name: "product_id", type: "string" },
    { name: "product_name", type: "string" },
    { name: "product_image", type: "string", index: false, optional: true },
    { name: "product_category", type: "string", facet: true },
    { name: "description", type: "string" },
    { name: "price", type: "float" },
    { name: "avgrating", type: "float" },
    { name: "rating_count", type: "int32" },
    {
      name: "embedding",
      type: "float[]",
      embed: {
        from: ["product_name", "description", "product_category"],
        model_config: { model_name: EMBEDDING_MODEL },
      },
    },
  ],
  default_sorting_field: "rating_count",
};
```
The `id` primary key is handled separately at import time (`product_id` → `id`) and isn't declared in `fields` (Typesense special-cases it). **First import is slow** the first time this model is used — Typesense downloads the `ts/all-MiniLM-L12-v2` weights on demand before it can embed, so the initial collection-create + import may take noticeably longer; subsequent runs are fast.

## Create-collection endpoint — `src/app/api/collections/route.ts`

Dedicated `POST` handler that provisions the products collection **with embedding support** from `PRODUCTS_SCHEMA`. Delegates to a thin `createProductsCollection()` helper in `src/lib/typesense/schema.ts` (or `search.ts`) that calls `client.collections().create(PRODUCTS_SCHEMA)`.

Response shapes:
- `201 { status: "created", collection: { name, num_documents, fields_count } }` — collection provisioned
- `409 { error: "Collection already exists", name }` — Typesense returns a 409/ObjectAlreadyExists; surface it as-is (idempotent, non-fatal)
- `502 { error: "Failed to create collection", detail?: ... }` — any other Typesense error

This gives a one-call way to stand up the schema (including the `ts/all-MiniLM-L12-v2` embedding field) without running the seed script; the seed script then only needs to import documents (and still creates-if-missing as a fallback).

## Search logic — `src/lib/typesense/search.ts`

Thin `searchProducts({ q, page, perPage })` wrapper around a **single-collection** `.documents().search()` call. Because the collection carries an embedding field, `query_by` includes it for **hybrid search** — Typesense combines keyword (BM25 over `product_name,description`) with semantic vector similarity in one ranked result set: `query_by: "product_name,description,embedding"`, keyword fields weighted above the vector. `multi_search` isn't warranted with only one collection. Maps Typesense hits to `ProductDocument[]` (dropping the raw `embedding` vector from the response payload — it's large and the UI doesn't need it), returns a `ProductSearchResponse`. Keeps the route handler itself trivial.

## `/api/health/route.ts`

Goes beyond a bare ping — checks three things in sequence and reports all in one response:
1. `client.health.retrieve()` — connectivity (no auth required)
2. `client.debug.retrieve()` — validates the API key, returns Typesense version
3. `client.collections(PRODUCTS_COLLECTION).retrieve()` — confirms the collection exists and its `num_documents`

Response shapes:
- `200 { status: "ok", checks: { connectivity, auth, collection } }` — everything healthy
- `200 { status: "degraded", checks: {...} }` — reachable/authed but collection missing or empty (informational, not an outage)
- `503 { status: "error", checks: {...} }` — unreachable or bad API key

## `/api/search/route.ts`

`GET` reading `q` (required, 400 if missing/blank), `page`/`per_page` (optional, defaulted 1/10, `per_page` capped at 50, invalid values silently clamped rather than erroring). Delegates to `searchProducts()`.

Response shapes:
- `200` → body matches `ProductSearchResponse`
- `400 { error: "Missing required query parameter: q" }`
- `502 { error: "Search backend unavailable", detail?: ... }` on any Typesense failure (`detail` omitted in production) — 502 because this route is a proxy to an upstream dependency

No cache config added — Next.js 16 Route Handlers are uncached by default, so this is already correct.

## Debounce + search hooks

`src/hooks/use-debounce.ts` — generic `useDebouncedValue<T>(value, delayMs): T`, no fetch logic, fully reusable.

`src/hooks/use-product-search.ts` — composes it: debounces the raw query (300ms), then in a `useEffect` keyed on the debounced value, **aborts any previous in-flight request** via `AbortController` before firing the next `fetch('/api/search?q=...')`. `AbortError` is swallowed silently (state isn't touched), so rapid typing produces at most one settled response — no stale-response race. Returns a discriminated union: `idle | loading | success { results, found } | error { message }`.

## UI components

- **`search-bar.tsx`** — controlled `<Input>` (shadcn), no debounce logic itself (that lives in the hook) so typing stays instantly responsive.
- **`product-card.tsx`** — `<Card>` with product image, name, `<Badge>` for category, `line-clamp-2` description, formatted price, rating (via `lucide-react`, already a dependency). **Uses plain `<img>` with `loading="lazy"` + `onError` fallback, not `next/image`** — the sample data's image hosts (`images.example-cdn.com`, `cdn.shopimg.in`) aren't in `next.config.ts`'s `images.remotePatterns` and may not resolve; revisit `next/image` once real CDN hosts are confirmed.
- **`product-card-skeleton.tsx`** — shimmer placeholder shaped like a real card, built from shadcn's `<Skeleton>` (`bg-muted animate-pulse rounded-md`). Verified: Tailwind v4's core already ships `animate-pulse`/`@keyframes pulse` (confirmed in `node_modules/tailwindcss/theme.css`), so **no custom shimmer keyframes need to be added to `globals.css`**.
- **`search-results.tsx`** — pure renderer over the hook's state: idle (prompt/nothing) → loading (grid of skeletons) → success+empty (no-results message) → success (responsive `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3` of cards) → error (inline message).
- **`search-experience.tsx`** — top-level `"use client"` orchestrator owning `rawQuery` state, wiring `useProductSearch` to `<SearchBar>` + `<SearchResults>`.
- **`src/app/page.tsx`** — becomes a thin Server Component rendering `<SearchExperience />` in place of the current create-next-app boilerplate; `layout.tsx` unchanged.

## shadcn components to install

```bash
npx shadcn@latest add card input badge skeleton
```
Matches the project's existing `base-nova` style (confirmed via `components.json` and the installed `Button`'s `@base-ui/react` + `cva` + `data-slot` pattern) — installing via CLI keeps `Input`'s focus/invalid-state styling consistent with `Button` rather than hand-rolling and risking drift.

## Optional seed script — `scripts/seed-typesense.mjs`

Run to import documents. Plain `.mjs` run via `node --env-file=.env scripts/seed-typesense.mjs` (Node 22 supports `--env-file` natively — no `dotenv` dependency needed). Creates the collection **with the same embedding schema** (`ts/all-MiniLM-L12-v2`) if it doesn't already exist (fallback to the `POST /api/collections` endpoint), then imports `products.jsonl` with `action: "upsert"` (mapping `product_id` → `id` for idempotent re-runs). Because embeddings are generated server-side on import, the first run may take a while as Typesense downloads the model. Not imported by the running app — a manual dev convenience only.

## API endpoints summary

| Method | Path | Purpose | Success | Notable errors |
|--------|------|---------|---------|----------------|
| `GET` | `/api/health` | Smoke-test Typesense: connectivity → API-key auth → products collection presence & `num_documents`. Reports all three checks in one response. | `200 { status: "ok", checks }` (or `"degraded"` if collection missing/empty) | `503` unreachable / bad key |
| `POST` | `/api/collections` | Provision the `products` collection **with the `ts/all-MiniLM-L12-v2` auto-embedding field** from `PRODUCTS_SCHEMA`. One-call schema setup. | `201 { status: "created", collection }` | `409` already exists · `502` create failed |
| `GET` | `/api/search?q=&page=&per_page=` | Hybrid (keyword + semantic) product search proxied to Typesense; returns normalized cards. `q` required, `page`/`per_page` optional (defaults 1/10, `per_page` capped 50). | `200 ProductSearchResponse` | `400` missing `q` · `502` backend failure |

All three are server-side Route Handlers; the admin API key never leaves the server.

## Verification plan

1. Fill real `.env` values per pre-flight step (HTTP for now); `npm install typesense`; `npx shadcn@latest add card input badge skeleton`; `npm run dev`.
2. **Provision the collection:** `curl -s -X POST http://localhost:3000/api/collections | jq` → expect `201` with the embedding field present (or `409` if it already exists).
3. **Seed data:** `npm run seed:typesense` (first run slow while the embedding model downloads).
4. **Health:** `curl -s http://localhost:3000/api/health | jq` → expect `status: "ok"`, `collection.num_documents` = 1000.
5. **Search happy path:** `curl -s "http://localhost:3000/api/search?q=mouse" | jq` → expect `found > 0`, results including the sample "Logitech Lightweight Mouse". Try a semantic query with no exact keyword (e.g. `q=laptop pointer device`) to confirm hybrid/embedding search returns relevant items.
6. **Validation:** `curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3000/api/search"` → expect `400` (missing `q`).
7. **Browser walkthrough** at `localhost:3000`: idle state on load → type a query → skeleton grid briefly → real cards render (image/name/badge/description/price/rating) → clear input returns to idle → a no-match query shows empty state → typing rapidly shows only the last request completing in DevTools Network (others cancelled) → dark mode toggle still reads correctly.
