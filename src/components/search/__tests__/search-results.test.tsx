// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SearchResults } from "@/components/search/search-results";
import type { ProductSearch } from "@/hooks/use-product-search";
import type { ProductDocument } from "@/types/product";

function search(overrides: Partial<ProductSearch> = {}): ProductSearch {
  return {
    status: "idle",
    results: [],
    found: 0,
    hasMore: false,
    loadingMore: false,
    loadMore: vi.fn(),
    ...overrides,
  };
}

const product: ProductDocument = {
  product_id: "P1",
  product_name: "Test Keyboard",
  product_image: "",
  product_category: "Keyboards",
  description: "desc",
  price: 1000,
  avgrating: 4,
  rating_count: 10,
};

describe("SearchResults", () => {
  it("shows example chips when idle and forwards clicks", () => {
    const onExample = vi.fn();
    render(<SearchResults search={search()} query="" onExample={onExample} />);
    fireEvent.click(screen.getByText("wireless mouse"));
    expect(onExample).toHaveBeenCalledWith("wireless mouse");
  });

  it("renders skeletons while loading", () => {
    const { container } = render(
      <SearchResults
        search={search({ status: "loading" })}
        query="mouse"
        onExample={vi.fn()}
      />,
    );
    expect(container.querySelectorAll(".shimmer").length).toBeGreaterThan(0);
  });

  it("renders the error message", () => {
    render(
      <SearchResults
        search={search({ status: "error", message: "backend down" })}
        query="mouse"
        onExample={vi.fn()}
      />,
    );
    expect(screen.getByText("backend down")).toBeInTheDocument();
  });

  it("renders an empty state when there are no results", () => {
    render(
      <SearchResults
        search={search({ status: "success" })}
        query="zzz"
        onExample={vi.fn()}
      />,
    );
    expect(screen.getByText(/No results for/)).toBeInTheDocument();
  });

  it("renders results and a working Load more button", () => {
    const loadMore = vi.fn();
    render(
      <SearchResults
        search={search({
          status: "success",
          results: [product],
          found: 2,
          hasMore: true,
          loadMore,
        })}
        query="keyboard"
        onExample={vi.fn()}
      />,
    );
    expect(screen.getByText("Test Keyboard")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /load more/i }));
    expect(loadMore).toHaveBeenCalled();
  });

  it("shows a loading state on Load more", () => {
    render(
      <SearchResults
        search={search({
          status: "success",
          results: [product],
          found: 2,
          hasMore: true,
          loadingMore: true,
        })}
        query="keyboard"
        onExample={vi.fn()}
      />,
    );
    expect(screen.getByText(/Loading/)).toBeInTheDocument();
  });
});
