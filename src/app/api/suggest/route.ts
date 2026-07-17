import { NextRequest, NextResponse } from "next/server";

import { suggestProducts } from "@/lib/typesense/search";
import type { ProductSuggestResponse } from "@/types/product";

/**
 * Type-ahead suggestions (up to 5) for the search dropdown. A blank query
 * returns an empty list rather than a 400 — the dropdown polls freely as the
 * user types. Runs server-side so the admin API key never reaches the browser.
 */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim();

  if (!q) {
    return NextResponse.json<ProductSuggestResponse>(
      { suggestions: [] },
      { status: 200 },
    );
  }

  try {
    const suggestions = await suggestProducts(q);
    return NextResponse.json<ProductSuggestResponse>(
      { suggestions },
      { status: 200 },
    );
  } catch (error) {
    console.error("Typesense suggest failed", error);
    return NextResponse.json(
      {
        error: "Suggestions unavailable",
        ...(process.env.NODE_ENV !== "production" && error instanceof Error
          ? { detail: error.message }
          : {}),
      },
      { status: 502 },
    );
  }
}
