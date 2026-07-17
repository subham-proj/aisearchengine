"use client";

import { useEffect, useRef, useState } from "react";

import { useDebouncedValue } from "@/hooks/use-debounce";
import type { ProductDocument, ProductSuggestResponse } from "@/types/product";

export type SuggestionsState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; suggestions: ProductDocument[] };

const DEBOUNCE_MS = 200;

/**
 * Debounced type-ahead suggestions for the search dropdown. Fetches up to 5
 * results from `/api/suggest`, aborting any superseded request so rapid typing
 * settles to one result set. Errors degrade silently to an empty list — the
 * dropdown is non-critical.
 */
export function useProductSuggestions(rawQuery: string): SuggestionsState {
  const query = useDebouncedValue(rawQuery.trim(), DEBOUNCE_MS);
  const [state, setState] = useState<SuggestionsState>({ status: "idle" });
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    controllerRef.current?.abort();

    if (!query) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState({ status: "idle" });
      return;
    }

    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ status: "loading" });

    fetch(`/api/suggest?q=${encodeURIComponent(query)}`, {
      signal: controller.signal,
    })
      .then((res) => res.json() as Promise<ProductSuggestResponse>)
      .then((data) => {
        setState({ status: "ready", suggestions: data.suggestions ?? [] });
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setState({ status: "ready", suggestions: [] });
      });

    return () => controller.abort();
  }, [query]);

  return state;
}
