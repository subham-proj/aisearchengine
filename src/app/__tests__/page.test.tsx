// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/search/search-experience", () => ({
  SearchExperience: () => <div>experience-stub</div>,
}));

import Home from "@/app/page";

describe("Home page", () => {
  it("renders the search experience inside a main landmark", () => {
    render(<Home />);
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByText("experience-stub")).toBeInTheDocument();
  });
});
