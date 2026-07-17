import { NextRequest, NextResponse } from "next/server";

import { searchProducts } from "@/lib/typesense/search";

/** Clamps a query-param number to a positive integer, falling back to a default. */
function positiveIntParam(raw: string | null, fallback: number): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    return fallback;
  }
  return value;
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

  const page = positiveIntParam(searchParams.get("page"), 1);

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
