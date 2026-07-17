import { Loader2, Search, X } from "lucide-react";

import { Input } from "@/components/ui/input";

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  isLoading?: boolean;
}

/**
 * Elevated, sticky-friendly search input with a focus glow, an inline loading
 * spinner, and a clear button. Holds no debounce logic — the input stays
 * instantly responsive while `useProductSearch` debounces the network call.
 */
export function SearchBar({ value, onChange, isLoading }: SearchBarProps) {
  return (
    <div className="group relative">
      {/* Gradient glow, revealed on focus. */}
      <div
        aria-hidden
        className="absolute -inset-0.5 rounded-2xl bg-gradient-to-r from-fuchsia-500/25 via-violet-500/25 to-indigo-500/25 opacity-0 blur-md transition-opacity duration-300 group-focus-within:opacity-100"
      />
      <div className="relative flex items-center gap-3 rounded-2xl border bg-card/90 px-4 shadow-sm backdrop-blur-md transition-colors duration-200 focus-within:border-ring/60">
        <Search className="size-5 shrink-0 text-muted-foreground" />
        <Input
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Search products by name, description, or meaning…"
          aria-label="Search products"
          autoFocus
          className="h-14 border-0 bg-transparent p-0 text-base shadow-none focus-visible:ring-0 md:text-base [&::-webkit-search-cancel-button]:appearance-none"
        />
        {isLoading ? (
          <Loader2 className="size-5 shrink-0 animate-spin text-muted-foreground" />
        ) : value ? (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Clear search"
            className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
