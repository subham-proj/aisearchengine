// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ProductCardSkeleton } from "@/components/search/product-card-skeleton";

describe("ProductCardSkeleton", () => {
  it("renders shimmer placeholders", () => {
    const { container } = render(<ProductCardSkeleton />);
    expect(container.querySelectorAll(".shimmer").length).toBeGreaterThan(0);
  });
});
