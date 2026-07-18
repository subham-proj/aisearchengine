/**
 * Serialized rate limiter for Groq LLM calls: at most one call per
 * `getRateLimitMs()`. Concurrent search requests don't all fire at once — they
 * queue and are spaced out. State lives on `globalThis` so it survives Next.js
 * dev-mode hot reloads (which would otherwise reset the queue).
 *
 * Note: this is per-process. It's the right model for a single Node server; it
 * would not coordinate across multiple serverless instances (out of scope here).
 */
const DEFAULT_RATE_LIMIT_MS = 2000;

/**
 * Minimum spacing between calls, read per-invocation from `GROQ_RATE_LIMIT_MS`
 * so it can be tuned (or shortened in tests) without a rebuild. Falls back to
 * the default for missing or non-positive values.
 */
export function getRateLimitMs(): number {
  const raw = Number(process.env.GROQ_RATE_LIMIT_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_RATE_LIMIT_MS;
}

const globalForRateLimiter = globalThis as unknown as {
  __groqRateChain?: Promise<unknown>;
  __groqLastRunAt?: number;
};

/**
 * Runs `fn` on a global queue, guaranteeing at least `getRateLimitMs()` between
 * the start of consecutive runs. Returns `fn`'s result; a rejection from `fn`
 * does not break the chain for subsequent callers.
 */
export function scheduleRateLimited<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForRateLimiter.__groqRateChain ?? Promise.resolve();

  const run = prev
    .catch(() => {
      /* swallow prior errors so one failure doesn't wedge the queue */
    })
    .then(async () => {
      const now = Date.now();
      const lastRunAt = globalForRateLimiter.__groqLastRunAt ?? 0;
      const wait = getRateLimitMs() - (now - lastRunAt);
      if (wait > 0) {
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
      globalForRateLimiter.__groqLastRunAt = Date.now();
      return fn();
    });

  // Keep the chain alive regardless of whether this run resolves or rejects.
  globalForRateLimiter.__groqRateChain = run.catch(() => undefined);

  return run;
}

/** Resets the shared queue state. Intended for tests. */
export function resetRateLimiter(): void {
  globalForRateLimiter.__groqRateChain = undefined;
  globalForRateLimiter.__groqLastRunAt = undefined;
}
