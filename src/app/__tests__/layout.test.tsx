import { describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

vi.mock("next/font/google", () => ({
  Inter: () => ({ variable: "--font-inter" }),
  Geist_Mono: () => ({ variable: "--font-geist-mono" }),
}));

import RootLayout, { metadata } from "@/app/layout";

describe("RootLayout", () => {
  it("exposes page metadata", () => {
    expect(metadata.title).toBeTruthy();
    expect(metadata.description).toBeTruthy();
  });

  it("wraps children in the html/body shell", () => {
    const element = RootLayout({ children: null }) as ReactElement<{
      lang: string;
    }>;
    expect(element.type).toBe("html");
    expect(element.props.lang).toBe("en");
  });
});
