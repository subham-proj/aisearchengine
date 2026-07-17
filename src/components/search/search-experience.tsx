"use client";

import { useState } from "react";
import { Search, Sparkles } from "lucide-react";

import { SearchBar } from "@/components/search/search-bar";
import { SearchResults } from "@/components/search/search-results";
import { useProductSearch } from "@/hooks/use-product-search";

/** Client orchestrator: owns the query input and wires it to the search state. */
export function SearchExperience() {
  const [query, setQuery] = useState("");
  const state = useProductSearch(query);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-24">
      <header className="flex flex-col items-center gap-5 pt-16 pb-10 text-center sm:pt-24">
        <span className="inline-flex items-center gap-2 rounded-full border bg-card/70 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur">
          <Sparkles className="size-3.5 text-violet-500" />
          Powered by Typesense · hybrid keyword + semantic search
        </span>

        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-fuchsia-500 via-violet-500 to-indigo-500 text-white shadow-lg shadow-violet-500/25">
            <Search className="size-5" />
          </span>
          <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            Product Search
          </h1>
        </div>

        <p className="max-w-xl text-balance text-muted-foreground">
          Search 1,000 products by name, description, or meaning. Results are
          ranked by a blend of keyword relevance and AI similarity.
        </p>
      </header>

      {/* Sticky so the search bar stays reachable while scrolling results. */}
      <div className="sticky top-4 z-30 mx-auto max-w-2xl">
        <SearchBar
          value={query}
          onChange={setQuery}
          isLoading={state.status === "loading"}
        />
      </div>

      <div className="pt-10">
        <SearchResults
          state={state}
          query={query.trim()}
          onExample={setQuery}
        />
      </div>
    </div>
  );
}
