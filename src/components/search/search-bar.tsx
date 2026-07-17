"use client";

import { useRef, useState } from "react";
import { ArrowRight, Loader2, Search, X } from "lucide-react";

import { SearchSuggestions } from "@/components/search/search-suggestions";
import { Input } from "@/components/ui/input";
import { useProductSuggestions } from "@/hooks/use-product-suggestions";

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (query: string) => void;
  isSearching?: boolean;
}

/**
 * Elevated search box with a live suggestion dropdown, keyboard navigation, a
 * submit button, and a clear button. Typing drives the suggestions; Enter, the
 * submit button, or selecting a suggestion triggers the full search via
 * `onSubmit`.
 */
export function SearchBar({ value, onChange, onSubmit, isSearching }: SearchBarProps) {
  const suggestionsState = useProductSuggestions(value);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const blurTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const suggestions =
    suggestionsState.status === "ready" ? suggestionsState.suggestions : [];
  const showDropdown = open && value.trim().length > 0;

  function submit(query: string) {
    const trimmed = query.trim();
    if (!trimmed) return;
    setOpen(false);
    setActiveIndex(-1);
    onSubmit(trimmed);
  }

  function handleChange(next: string) {
    onChange(next);
    setActiveIndex(-1);
    setOpen(true);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (event.key === "ArrowDown" && showDropdown && suggestions.length > 0) {
      event.preventDefault();
      setActiveIndex((prev) => Math.min(prev + 1, suggestions.length - 1));
      return;
    }
    if (event.key === "ArrowUp" && showDropdown && suggestions.length > 0) {
      event.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, -1));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const active = activeIndex >= 0 ? suggestions[activeIndex] : undefined;
      submit(active ? active.product_name : value);
    }
  }

  return (
    <div className="group relative">
      {/* Gradient glow, revealed on focus. */}
      <div
        aria-hidden
        className="absolute -inset-0.5 rounded-2xl bg-gradient-to-r from-fuchsia-500/25 via-violet-500/25 to-indigo-500/25 opacity-0 blur-md transition-opacity duration-300 group-focus-within:opacity-100"
      />
      <div className="relative flex items-center gap-3 rounded-2xl border bg-card/90 pr-2 pl-4 shadow-sm backdrop-blur-md transition-colors duration-200 focus-within:border-ring/60">
        <Search className="size-5 shrink-0 text-muted-foreground" />
        <Input
          type="search"
          value={value}
          onChange={(event) => handleChange(event.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            blurTimeout.current = setTimeout(() => setOpen(false), 120);
          }}
          placeholder="Search products by name, description, or meaning…"
          aria-label="Search products"
          aria-expanded={showDropdown}
          role="combobox"
          aria-controls="search-suggestions"
          autoFocus
          autoComplete="off"
          className="h-14 border-0 bg-transparent p-0 text-base shadow-none focus-visible:ring-0 md:text-base [&::-webkit-search-cancel-button]:appearance-none"
        />
        {suggestionsState.status === "loading" ? (
          <Loader2 className="size-5 shrink-0 animate-spin text-muted-foreground" />
        ) : value ? (
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => handleChange("")}
            aria-label="Clear search"
            className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => submit(value)}
          disabled={!value.trim() || isSearching}
          aria-label="Search"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-fuchsia-500 via-violet-500 to-indigo-500 text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {isSearching ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <ArrowRight className="size-4" />
          )}
        </button>
      </div>

      {showDropdown ? (
        <div id="search-suggestions">
          <SearchSuggestions
            state={suggestionsState}
            activeIndex={activeIndex}
            onHover={setActiveIndex}
            onSelect={(product) => {
              onChange(product.product_name);
              submit(product.product_name);
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
