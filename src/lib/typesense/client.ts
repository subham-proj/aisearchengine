import { Client } from "typesense";

/**
 * Reads a required environment variable, throwing a clear error if it is
 * missing so misconfiguration surfaces at request time rather than as an
 * opaque network failure deep inside the Typesense client.
 */
function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

/**
 * The Typesense client is a stateless HTTP wrapper. We cache a single instance
 * on `globalThis` so that Next.js dev-mode hot reloads (which re-evaluate
 * modules) reuse the same client instead of constructing a new one on every
 * reload — the canonical Next.js singleton idiom.
 */
const globalForTypesense = globalThis as unknown as {
  __typesenseClient?: Client;
};

export function getTypesenseClient(): Client {
  if (!globalForTypesense.__typesenseClient) {
    globalForTypesense.__typesenseClient = new Client({
      nodes: [
        {
          host: requiredEnv("TYPESENSE_HOST"),
          port: Number(process.env.TYPESENSE_PORT ?? 80),
          protocol: process.env.TYPESENSE_PROTOCOL ?? "http",
        },
      ],
      apiKey: requiredEnv("TYPESENSE_API_KEY"),
      connectionTimeoutSeconds: 5,
    });
  }
  return globalForTypesense.__typesenseClient;
}

export const PRODUCTS_COLLECTION =
  process.env.TYPESENSE_COLLECTION_NAME ?? "products";

export const EMBEDDING_MODEL =
  process.env.TYPESENSE_EMBEDDING_MODEL ?? "ts/all-MiniLM-L12-v2";
