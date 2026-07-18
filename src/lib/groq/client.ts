import Groq from "groq-sdk";

/**
 * Groq client used for natural-language query understanding on full search.
 * Like the Typesense client, it's cached on `globalThis` so Next.js dev-mode
 * hot reloads reuse a single instance instead of constructing a new one on
 * every module re-evaluation.
 */
const globalForGroq = globalThis as unknown as {
  __groqClient?: Groq;
};

/** Whether a Groq API key is configured. Callers fall back to plain search when false. */
export function isGroqConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY);
}

/** Model used for query parsing. Overridable via env; defaults to a fast Llama instruct model. */
export const GROQ_MODEL = process.env.GROQ_MODEL ?? "llama-3.3-70b-versatile";

/**
 * Returns the singleton Groq client. Throws if `GROQ_API_KEY` is missing —
 * callers should gate on `isGroqConfigured()` first so a missing key degrades
 * to unfiltered search rather than erroring.
 */
export function getGroqClient(): Groq {
  if (!globalForGroq.__groqClient) {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      throw new Error("Missing required environment variable: GROQ_API_KEY");
    }
    globalForGroq.__groqClient = new Groq({ apiKey });
  }
  return globalForGroq.__groqClient;
}
