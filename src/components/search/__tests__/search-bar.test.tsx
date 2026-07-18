// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SearchBar } from "@/components/search/search-bar";

function setup(value = "mouse") {
  const onChange = vi.fn();
  const onSubmit = vi.fn();
  render(
    <SearchBar value={value} onChange={onChange} onSubmit={onSubmit} />,
  );
  return { onChange, onSubmit };
}

describe("SearchBar", () => {
  it("propagates typing via onChange", () => {
    const { onChange } = setup("");
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "abc" },
    });
    expect(onChange).toHaveBeenCalledWith("abc");
  });

  it("submits the trimmed value on Enter", () => {
    const { onSubmit } = setup("  mouse  ");
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledWith("mouse");
  });

  it("submits when the search button is clicked", () => {
    const { onSubmit } = setup("mouse");
    fireEvent.click(screen.getByLabelText("Search"));
    expect(onSubmit).toHaveBeenCalledWith("mouse");
  });

  it("clears the value via the clear button", () => {
    const { onChange } = setup("mouse");
    fireEvent.click(screen.getByLabelText("Clear search"));
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("disables submit and hides clear when empty", () => {
    setup("");
    expect(screen.getByLabelText("Search")).toBeDisabled();
    expect(screen.queryByLabelText("Clear search")).not.toBeInTheDocument();
  });
});
