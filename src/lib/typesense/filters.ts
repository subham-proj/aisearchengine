import type { ParsedQuery, SortIntent } from "@/lib/query/parse";

/**
 * Builds a Typesense `filter_by` expression from parsed constraints. Values are
 * validated before they reach here (numbers are finite, `category` is already
 * one of the known values), so this only assembles the string. Returns
 * `undefined` when there are no constraints to apply.
 */
export function buildFilterBy(parsed: ParsedQuery): string | undefined {
  const clauses: string[] = [];

  if (parsed.price_min !== null) clauses.push(`price:>=${parsed.price_min}`);
  if (parsed.price_max !== null) clauses.push(`price:<=${parsed.price_max}`);
  if (parsed.min_rating !== null) {
    clauses.push(`avgrating:>=${parsed.min_rating}`);
  }
  if (parsed.category !== null) {
    // Backticks make it an exact match even when the value contains spaces.
    clauses.push(`product_category:=\`${parsed.category}\``);
  }

  return clauses.length > 0 ? clauses.join(" && ") : undefined;
}

const SORT_BY: Record<SortIntent, string> = {
  price_asc: "price:asc",
  price_desc: "price:desc",
  rating_desc: "avgrating:desc",
  popularity_desc: "rating_count:desc",
};

/** Maps the parsed sort intent to a Typesense `sort_by`, or `undefined` for default relevance. */
export function buildSortBy(parsed: ParsedQuery): string | undefined {
  return parsed.sort ? SORT_BY[parsed.sort] : undefined;
}
