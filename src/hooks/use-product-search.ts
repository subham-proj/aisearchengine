"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type {
  ApiErrorResponse,
  ProductDocument,
  ProductSearchResponse,
} from "@/types/product";

interface SearchState {
  status: "idle" | "loading" | "success" | "error";
  results: ProductDocument[];
  found: number;
  page: number;
  message?: string;
  loadingMore: boolean;
}

export interface ProductSearch {
  status: SearchState["status"];
  results: ProductDocument[];
  found: number;
  hasMore: boolean;
  loadingMore: boolean;
  message?: string;
  loadMore: () => void;
}

const IDLE: SearchState = {
  status: "idle",
  results: [],
  found: 0,
  page: 0,
  loadingMore: false,
};

async function fetchPage(
  query: string,
  page: number,
  signal: AbortSignal,
): Promise<ProductSearchResponse> {
  const res = await fetch(
    `/api/search?q=${encodeURIComponent(query)}&page=${page}`,
    { signal },
  );
  if (!res.ok) {
    const body = (await res
      .json()
      .catch(() => ({}))) as Partial<ApiErrorResponse>;
    throw new Error(body.error ?? `Search failed (${res.status})`);
  }
  return res.json() as Promise<ProductSearchResponse>;
}

/**
 * Full product search driven by a *submitted* query (not per-keystroke).
 * Fetches page 1 whenever `query` changes and exposes `loadMore()` to append
 * the next page. Superseded requests are aborted to avoid stale-result races.
 */
export function useProductSearch(query: string): ProductSearch {
  const [state, setState] = useState<SearchState>(IDLE);
  const controllerRef = useRef<AbortController | null>(null);
  // Mirror of state read synchronously from event handlers (loadMore), and a
  // guard flag set synchronously to survive React StrictMode double-invokes.
  const stateRef = useRef(state);
  const loadingMoreRef = useRef(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Reset + fetch page 1 whenever the submitted query changes.
  useEffect(() => {
    controllerRef.current?.abort();
    loadingMoreRef.current = false;

    if (!query) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState(IDLE);
      return;
    }

    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ ...IDLE, status: "loading" });

    fetchPage(query, 1, controller.signal)
      .then((data) => {
        setState({
          status: "success",
          results: data.results,
          found: data.found,
          page: 1,
          loadingMore: false,
        });
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setState({
          ...IDLE,
          status: "error",
          message: error instanceof Error ? error.message : "Something went wrong",
        });
      });

    return () => controller.abort();
  }, [query]);

  const loadMore = useCallback(() => {
    const current = stateRef.current;
    const hasMore = current.results.length < current.found;
    if (current.status !== "success" || loadingMoreRef.current || !hasMore) {
      return;
    }

    loadingMoreRef.current = true;
    const nextPage = current.page + 1;
    const controller = new AbortController();
    controllerRef.current = controller;
    setState((prev) => ({ ...prev, loadingMore: true }));

    fetchPage(query, nextPage, controller.signal)
      .then((data) => {
        loadingMoreRef.current = false;
        setState((prev) => ({
          ...prev,
          results: [...prev.results, ...data.results],
          found: data.found,
          page: nextPage,
          loadingMore: false,
        }));
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        loadingMoreRef.current = false;
        setState((prev) => ({ ...prev, loadingMore: false }));
      });
  }, [query]);

  return {
    status: state.status,
    results: state.results,
    found: state.found,
    hasMore: state.results.length < state.found,
    loadingMore: state.loadingMore,
    message: state.message,
    loadMore,
  };
}
