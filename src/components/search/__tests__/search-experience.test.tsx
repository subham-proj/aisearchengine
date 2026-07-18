// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const useProductSearch = vi.fn();
vi.mock("@/hooks/use-product-search", () => ({
  useProductSearch: (query: string) => useProductSearch(query),
}));

import { SearchExperience } from "@/components/search/search-experience";

const idleSearch = {
  status: "idle" as const,
  results: [],
  found: 0,
  hasMore: false,
  loadingMore: false,
  loadMore: vi.fn(),
};

beforeEach(() => {
  useProductSearch.mockReset().mockReturnValue(idleSearch);
});

describe("SearchExperience", () => {
  it("renders the header and drives search from an example chip", () => {
    render(<SearchExperience />);
    expect(screen.getByText("AI Search Engine")).toBeInTheDocument();

    // Initial render searches with the empty submitted query.
    expect(useProductSearch).toHaveBeenCalledWith("");

    fireEvent.click(screen.getByText("gaming laptop"));
    expect(useProductSearch).toHaveBeenLastCalledWith("gaming laptop");
  });

  it("submits the typed query on Enter", () => {
    render(<SearchExperience />);
    const input = screen.getByRole("searchbox");
    fireEvent.change(input, { target: { value: "keyboard" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(useProductSearch).toHaveBeenLastCalledWith("keyboard");
  });
});
