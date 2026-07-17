import { NextRequest, NextResponse } from "next/server";

import { searchProducts } from "@/lib/typesense/search";

const MAX_PER_PAGE = 50;

/** Clamps a query-param number to a positive integer, falling back to a default. */
function positiveIntParam(raw: string | null, fallback: number, max?: number): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    return fallback;
  }
  return max ? Math.min(value, max) : value;
}

/**
 * Proxies a product search to Typesense. `q` is required; `page`/`per_page`
 * are optional and defaulted/clamped. Runs server-side so the admin API key
 * never reaches the browser.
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

  const page = positiveIntParam(searchParams.get("page"), 1);
  const perPage = positiveIntParam(searchParams.get("per_page"), 10, MAX_PER_PAGE);

  try {
    const response = await searchProducts({ q, page, perPage });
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
