import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  getRateLimitMs,
  resetRateLimiter,
  scheduleRateLimited,
} from "@/lib/groq/rate-limiter";

const RATE_MS = 100;
const originalEnv = process.env.GROQ_RATE_LIMIT_MS;

beforeEach(() => {
  process.env.GROQ_RATE_LIMIT_MS = String(RATE_MS);
  resetRateLimiter();
});

afterEach(() => {
  if (originalEnv === undefined) delete process.env.GROQ_RATE_LIMIT_MS;
  else process.env.GROQ_RATE_LIMIT_MS = originalEnv;
  resetRateLimiter();
});

describe("getRateLimitMs", () => {
  it("reads the env override", () => {
    expect(getRateLimitMs()).toBe(RATE_MS);
  });

  it("falls back to the default for invalid values", () => {
    process.env.GROQ_RATE_LIMIT_MS = "-5";
    expect(getRateLimitMs()).toBe(2000);
    process.env.GROQ_RATE_LIMIT_MS = "not-a-number";
    expect(getRateLimitMs()).toBe(2000);
  });
});

describe("scheduleRateLimited", () => {
  it("runs a single task and returns its value", async () => {
    await expect(scheduleRateLimited(async () => 42)).resolves.toBe(42);
  });

  it("spaces consecutive tasks by at least the rate limit", async () => {
    const starts: number[] = [];
    const record = () =>
      scheduleRateLimited(async () => {
        starts.push(Date.now());
      });

    await Promise.all([record(), record(), record()]);

    expect(starts).toHaveLength(3);
    // Allow a small scheduler slack below the nominal interval.
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(RATE_MS - 20);
    expect(starts[2] - starts[1]).toBeGreaterThanOrEqual(RATE_MS - 20);
  });

  it("preserves FIFO ordering", async () => {
    const order: number[] = [];
    await Promise.all([
      scheduleRateLimited(async () => order.push(1)),
      scheduleRateLimited(async () => order.push(2)),
      scheduleRateLimited(async () => order.push(3)),
    ]);
    expect(order).toEqual([1, 2, 3]);
  });

  it("does not let one rejection wedge the queue", async () => {
    const failing = scheduleRateLimited(async () => {
      throw new Error("boom");
    });
    await expect(failing).rejects.toThrow("boom");

    await expect(scheduleRateLimited(async () => "ok")).resolves.toBe("ok");
  });
});
