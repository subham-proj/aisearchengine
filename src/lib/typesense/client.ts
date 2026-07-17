import { Client } from "typesense";
import type { NodeConfiguration } from "typesense/lib/Typesense/Configuration";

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

function node(): NodeConfiguration {
  return {
    host: requiredEnv("TYPESENSE_HOST"),
    port: Number(process.env.TYPESENSE_PORT ?? 80),
    protocol: process.env.TYPESENSE_PROTOCOL ?? "http",
  };
}

// Search must fail fast; admin ops (collection create) can be slow the first
// time because Typesense downloads the embedding model on demand.
const SEARCH_TIMEOUT_SECONDS = 5;
const ADMIN_TIMEOUT_SECONDS = 120;

/**
 * The Typesense client is a stateless HTTP wrapper. We cache single instances
 * on `globalThis` so Next.js dev-mode hot reloads (which re-evaluate modules)
 * reuse them instead of constructing new clients on every reload — the
 * canonical Next.js singleton idiom.
 */
const globalForTypesense = globalThis as unknown as {
  __typesenseClient?: Client;
  __typesenseAdminClient?: Client;
};

/** Singleton client for the search hot path (short timeout). */
export function getTypesenseClient(): Client {
  if (!globalForTypesense.__typesenseClient) {
    globalForTypesense.__typesenseClient = new Client({
      nodes: [node()],
      apiKey: requiredEnv("TYPESENSE_API_KEY"),
      connectionTimeoutSeconds: SEARCH_TIMEOUT_SECONDS,
    });
  }
  return globalForTypesense.__typesenseClient;
}

/**
 * Singleton client for admin/schema operations (long timeout). Creating an
 * embedding collection for the first time triggers a model download on the
 * Typesense server, which can exceed the search client's short timeout.
 */
export function getTypesenseAdminClient(): Client {
  if (!globalForTypesense.__typesenseAdminClient) {
    globalForTypesense.__typesenseAdminClient = new Client({
      nodes: [node()],
      apiKey: requiredEnv("TYPESENSE_API_KEY"),
      connectionTimeoutSeconds: ADMIN_TIMEOUT_SECONDS,
    });
  }
  return globalForTypesense.__typesenseAdminClient;
}

export const PRODUCTS_COLLECTION =
  process.env.TYPESENSE_COLLECTION_NAME ?? "products";

export const EMBEDDING_MODEL =
  process.env.TYPESENSE_EMBEDDING_MODEL ?? "ts/all-MiniLM-L12-v2";
