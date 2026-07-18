// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ProductCard } from "@/components/search/product-card";
import type { ProductDocument } from "@/types/product";

const product: ProductDocument = {
  product_id: "P1",
  product_name: "Cosmic Byte Keyboard",
  product_image: "https://cdn.example.com/kb.jpg",
  product_category: "Keyboards",
  description: "A mechanical keyboard.",
  price: 4089,
  avgrating: 3.2,
  rating_count: 997,
};

describe("ProductCard", () => {
  it("renders name, category, price and rating", () => {
    render(<ProductCard product={product} />);
    expect(screen.getByText("Cosmic Byte Keyboard")).toBeInTheDocument();
    expect(screen.getByText("Keyboards")).toBeInTheDocument();
    expect(screen.getByText("₹4,089")).toBeInTheDocument();
    expect(screen.getByText("3.2")).toBeInTheDocument();
    expect(screen.getByText("(997)")).toBeInTheDocument();
  });

  it("shows the image, then falls back on load error", () => {
    render(<ProductCard product={product} />);
    const img = screen.getByRole("img");
    expect(img).toHaveAttribute("src", product.product_image);
    fireEvent.error(img);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("renders the placeholder when there is no image", () => {
    render(<ProductCard product={{ ...product, product_image: "" }} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});
