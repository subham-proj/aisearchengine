import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  GROQ_MODEL,
  getGroqClient,
  isGroqConfigured,
} from "@/lib/groq/client";

const globalForGroq = globalThis as unknown as { __groqClient?: unknown };
const originalKey = process.env.GROQ_API_KEY;

beforeEach(() => {
  globalForGroq.__groqClient = undefined;
});

afterEach(() => {
  if (originalKey === undefined) delete process.env.GROQ_API_KEY;
  else process.env.GROQ_API_KEY = originalKey;
  globalForGroq.__groqClient = undefined;
});

describe("isGroqConfigured", () => {
  it("is false when the key is unset", () => {
    delete process.env.GROQ_API_KEY;
    expect(isGroqConfigured()).toBe(false);
  });

  it("is true when the key is set", () => {
    process.env.GROQ_API_KEY = "gsk_test";
    expect(isGroqConfigured()).toBe(true);
  });
});

describe("getGroqClient", () => {
  it("throws a clear error when the key is missing", () => {
    delete process.env.GROQ_API_KEY;
    expect(() => getGroqClient()).toThrow(/GROQ_API_KEY/);
  });

  it("returns a singleton when configured", () => {
    process.env.GROQ_API_KEY = "gsk_test";
    const a = getGroqClient();
    const b = getGroqClient();
    expect(a).toBe(b);
  });
});

describe("GROQ_MODEL", () => {
  it("has a non-empty default", () => {
    expect(GROQ_MODEL.length).toBeGreaterThan(0);
  });
});
