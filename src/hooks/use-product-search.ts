"use client";

import { useEffect, useRef, useState } from "react";

import { useDebouncedValue } from "@/hooks/use-debounce";
import type { ProductDocument, ProductSearchResponse } from "@/types/product";

export type SearchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; results: ProductDocument[]; found: number }
  | { status: "error"; message: string };

const DEBOUNCE_MS = 300;

/**
 * Debounced product search against `GET /api/search`.
 *
 * The raw query is debounced, then each debounced change fires a fetch while
 * aborting any previous in-flight request via AbortController. Aborted
 * requests are ignored, so rapid typing settles to exactly one result set with
 * no stale-response races.
 */
export function useProductSearch(rawQuery: string): SearchState {
  const query = useDebouncedValue(rawQuery.trim(), DEBOUNCE_MS);
  const [state, setState] = useState<SearchState>({ status: "idle" });
  const controllerRef = useRef<AbortController | null>(null);

  // This effect synchronizes React state with an external system (the search
  // API) in response to the debounced query — the idle/loading transitions are
  // intentionally set synchronously, which the set-state-in-effect lint rule
  // flags as a false positive for this data-fetching pattern.
  useEffect(() => {
    // Cancel any request from a previous query before starting a new one.
    controllerRef.current?.abort();

    if (!query) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState({ status: "idle" });
      return;
    }

    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ status: "loading" });

    fetch(`/api/search?q=${encodeURIComponent(query)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error ?? `Search failed (${res.status})`);
        }
        return res.json() as Promise<ProductSearchResponse>;
      })
      .then((data) => {
        setState({
          status: "success",
          results: data.results,
          found: data.found,
        });
      })
      .catch((error: unknown) => {
        // A superseded request was aborted — leave state for the newer one.
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setState({
          status: "error",
          message: error instanceof Error ? error.message : "Something went wrong",
        });
      });

    return () => controller.abort();
  }, [query]);

  return state;
}
