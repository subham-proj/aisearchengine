"use client";

import { ArrowRight, Loader2, Search, X } from "lucide-react";

import { Input } from "@/components/ui/input";

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (query: string) => void;
  isSearching?: boolean;
}

/**
 * Elevated search box with a submit button and a clear button. Enter or the
 * submit button triggers the full search via `onSubmit`.
 */
export function SearchBar({ value, onChange, onSubmit, isSearching }: SearchBarProps) {
  function submit(query: string) {
    const trimmed = query.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      submit(value);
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
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Start Typing..."
          aria-label="Search products"
          autoFocus
          autoComplete="off"
          className="h-14 border-0 bg-transparent p-0 text-base shadow-none focus-visible:ring-0 md:text-base [&::-webkit-search-cancel-button]:appearance-none"
        />
        {value ? (
          <button
            type="button"
            onClick={() => onChange("")}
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
    </div>
  );
}
