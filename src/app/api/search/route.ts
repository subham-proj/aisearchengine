import { NextRequest, NextResponse } from "next/server";

import { searchProducts } from "@/lib/typesense/search";

/** Guardrails on user-supplied params: reject absurd queries, cap pagination depth. */
const MAX_QUERY_LENGTH = 256;
const MAX_PAGE = 100;

/**
 * Clamps a query-param number to a positive integer within `[1, max]`, falling
 * back to a default for missing/invalid input.
 */
function pageParam(raw: string | null, fallback: number, max: number): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    return fallback;
  }
  return Math.min(value, max);
}

/**
 * Proxies a full product search to Typesense (multi_search, 80/20 hybrid, 10
 * per page). `q` is required; `page` is optional and defaulted/clamped. Runs
 * server-side so the admin API key never reaches the browser.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const q = searchParams.get("q")?.trim();

  if (!q) {
    return NextResponse.json(
      { error: "Missing required query parameter: q" },
      { status: 400 },
    );
  }

  if (q.length > MAX_QUERY_LENGTH) {
    return NextResponse.json(
      { error: `Query too long (max ${MAX_QUERY_LENGTH} characters)` },
      { status: 400 },
    );
  }

  const page = pageParam(searchParams.get("page"), 1, MAX_PAGE);

  try {
    const response = await searchProducts({ q, page });
    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    console.error("Typesense search failed", error);
    return NextResponse.json(
      {
        error: "Search backend unavailable",
        ...(process.env.NODE_ENV !== "production" && error instanceof Error
          ? { detail: error.message }
          : {}),
      },
      { status: 502 },
    );
  }
}
