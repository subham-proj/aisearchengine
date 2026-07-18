/**
 * Serialized rate limiter for Groq LLM calls: at most one call per
 * `RATE_LIMIT_MS`. Concurrent search requests don't all fire at once — they
 * queue and are spaced out. State lives on `globalThis` so it survives Next.js
 * dev-mode hot reloads (which would otherwise reset the queue).
 *
 * Note: this is per-process. It's the right model for a single Node server; it
 * would not coordinate across multiple serverless instances (out of scope here).
 */
const RATE_LIMIT_MS = 2000;

const globalForRateLimiter = globalThis as unknown as {
  __groqRateChain?: Promise<unknown>;
  __groqLastRunAt?: number;
};

/**
 * Runs `fn` on a global queue, guaranteeing at least `RATE_LIMIT_MS` between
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
      const wait = RATE_LIMIT_MS - (now - lastRunAt);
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
