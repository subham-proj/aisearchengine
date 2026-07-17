"use client";

import { useState } from "react";
import { ImageOff, Search } from "lucide-react";

import type { SuggestionsState } from "@/hooks/use-product-suggestions";
import { cn } from "@/lib/utils";
import type { ProductDocument } from "@/types/product";

const priceFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

interface SearchSuggestionsProps {
  state: SuggestionsState;
  activeIndex: number;
  onSelect: (product: ProductDocument) => void;
  onHover: (index: number) => void;
}

/** Absolutely-positioned dropdown of up to 5 type-ahead matches. */
export function SearchSuggestions({
  state,
  activeIndex,
  onSelect,
  onHover,
}: SearchSuggestionsProps) {
  const panel =
    "absolute z-40 mt-2 w-full overflow-hidden rounded-xl border bg-popover p-1.5 shadow-lg";

  if (state.status === "loading") {
    return (
      <div className={panel}>
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="flex items-center gap-3 rounded-lg px-2 py-2">
            <div className="size-10 shrink-0 animate-pulse rounded-md bg-muted" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3.5 w-2/3 animate-pulse rounded bg-muted" />
              <div className="h-3 w-1/3 animate-pulse rounded bg-muted" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (state.status !== "ready" || state.suggestions.length === 0) {
    if (state.status === "ready") {
      return (
        <div className={panel}>
          <p className="px-3 py-4 text-center text-sm text-muted-foreground">
            No matches — press Enter to search anyway.
          </p>
        </div>
      );
    }
    return null;
  }

  return (
    <ul className={panel} role="listbox">
      {state.suggestions.map((product, index) => (
        <li key={product.product_id} role="option" aria-selected={index === activeIndex}>
          <button
            type="button"
            // Keep focus in the input so the dropdown's blur-close doesn't race
            // the click.
            onMouseDown={(event) => event.preventDefault()}
            onMouseEnter={() => onHover(index)}
            onClick={() => onSelect(product)}
            className={cn(
              "flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors",
              index === activeIndex ? "bg-muted" : "hover:bg-muted/60",
            )}
          >
            <Thumb src={product.product_image} alt={product.product_name} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">
                {product.product_name}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {product.product_category}
              </span>
            </span>
            <span className="shrink-0 text-sm font-semibold">
              {priceFormatter.format(product.price)}
            </span>
            <Search className="size-3.5 shrink-0 text-muted-foreground/50" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Thumb({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-muted">
        <ImageOff className="size-4 text-muted-foreground/60" />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className="size-10 shrink-0 rounded-md object-cover"
    />
  );
}
