"use client";

import type { ReactNode } from "react";
import { PackageSearch, Search, SearchX, Sparkles } from "lucide-react";

import { ProductCard } from "@/components/search/product-card";
import { ProductCardSkeleton } from "@/components/search/product-card-skeleton";
import type { SearchState } from "@/hooks/use-product-search";

const SKELETON_COUNT = 8;
const EXAMPLE_QUERIES = [
  "wireless mouse",
  "office chair",
  "gaming laptop",
  "coffee maker",
  "running shoes",
];

interface SearchResultsProps {
  state: SearchState;
  query: string;
  onExample: (query: string) => void;
}

/** Renders the search state machine: idle / loading / error / empty / results. */
export function SearchResults({ state, query, onExample }: SearchResultsProps) {
  if (state.status === "idle") {
    return (
      <EmptyState
        icon={<Sparkles className="size-7" />}
        title="Search the catalog"
        description="Find products by name, description, or meaning — results are ranked by hybrid keyword + AI similarity."
      >
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {EXAMPLE_QUERIES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => onExample(example)}
              className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-sm text-muted-foreground shadow-sm transition-colors hover:border-ring/50 hover:text-foreground"
            >
              <Search className="size-3.5" />
              {example}
            </button>
          ))}
        </div>
      </EmptyState>
    );
  }

  if (state.status === "loading") {
    return (
      <ResultsGrid>
        {Array.from({ length: SKELETON_COUNT }).map((_, index) => (
          <ProductCardSkeleton key={index} />
        ))}
      </ResultsGrid>
    );
  }

  if (state.status === "error") {
    return (
      <EmptyState
        variant="destructive"
        icon={<SearchX className="size-7" />}
        title="Something went wrong"
        description={state.message}
      />
    );
  }

  if (state.results.length === 0) {
    return (
      <EmptyState
        icon={<PackageSearch className="size-7" />}
        title={`No results for “${query}”`}
        description="Try a different or more general search term."
      />
    );
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        <span className="font-semibold text-foreground">
          {state.found.toLocaleString("en-IN")}
        </span>{" "}
        result{state.found === 1 ? "" : "s"} for{" "}
        <span className="font-medium text-foreground">“{query}”</span>
      </p>
      <ResultsGrid>
        {state.results.map((product, index) => (
          <div
            key={product.product_id}
            className="animate-in fade-in slide-in-from-bottom-3 fill-mode-both duration-500"
            style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
          >
            <ProductCard product={product} />
          </div>
        ))}
      </ResultsGrid>
    </div>
  );
}

function ResultsGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {children}
    </div>
  );
}

function EmptyState({
  icon,
  title,
  description,
  children,
  variant = "default",
}: {
  icon: ReactNode;
  title: string;
  description: string;
  children?: ReactNode;
  variant?: "default" | "destructive";
}) {
  return (
    <div className="animate-in fade-in duration-500 flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed py-20 text-center">
      <div
        className={
          variant === "destructive"
            ? "grid size-16 place-items-center rounded-2xl bg-destructive/10 text-destructive"
            : "grid size-16 place-items-center rounded-2xl bg-gradient-to-br from-fuchsia-500/15 via-violet-500/15 to-indigo-500/15 text-violet-500 dark:text-violet-400"
        }
      >
        {icon}
      </div>
      <div className="space-y-1.5">
        <p className="text-base font-semibold">{title}</p>
        <p className="mx-auto max-w-md text-sm text-muted-foreground">
          {description}
        </p>
      </div>
      {children}
    </div>
  );
}
