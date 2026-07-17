import { NextResponse } from "next/server";
import { Errors } from "typesense";

import { getTypesenseClient, PRODUCTS_COLLECTION } from "@/lib/typesense/client";

/**
 * Smoke-tests the Typesense backend in three stages and reports all results in
 * one response:
 *   1. connectivity (no auth required)
 *   2. API-key auth
 *   3. products collection presence + document count
 *
 * Returns 503 if the instance is unreachable or the key is invalid; 200 with
 * status "degraded" if reachable/authed but the collection is missing/empty.
 */
export async function GET() {
  const client = getTypesenseClient();
  const checks: Record<string, unknown> = {};

  // 1. Connectivity — does not require a valid API key.
  try {
    checks.connectivity = await client.health.retrieve();
  } catch (error) {
    return NextResponse.json(
      {
        status: "error",
        checks: {
          connectivity: {
            ok: false,
            message: error instanceof Error ? error.message : "unreachable",
          },
        },
      },
      { status: 503 },
    );
  }

  // 2. Auth — validates the admin API key and returns the Typesense version.
  try {
    const debug = await client.debug.retrieve();
    checks.auth = { ok: true, version: debug.version };
  } catch (error) {
    return NextResponse.json(
      {
        status: "error",
        checks: {
          connectivity: checks.connectivity,
          auth: {
            ok: false,
            message: error instanceof Error ? error.message : "auth failed",
          },
        },
      },
      { status: 503 },
    );
  }

  // 3. Collection presence + document count. A missing/empty collection is
  //    informational (data not provisioned yet), not an outage.
  let status: "ok" | "degraded" = "ok";
  try {
    const collection = await client.collections(PRODUCTS_COLLECTION).retrieve();
    checks.collection = {
      ok: true,
      name: collection.name,
      num_documents: collection.num_documents,
    };
    if (collection.num_documents === 0) {
      status = "degraded";
    }
  } catch (error) {
    status = "degraded";
    checks.collection = {
      ok: false,
      message:
        error instanceof Errors.ObjectNotFound
          ? `Collection "${PRODUCTS_COLLECTION}" not found — POST /api/collections, then run the seed script`
          : error instanceof Error
            ? error.message
            : "collection check failed",
    };
  }

  return NextResponse.json({ status, checks }, { status: 200 });
}
