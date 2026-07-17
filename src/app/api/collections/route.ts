import { NextResponse } from "next/server";
import { Errors } from "typesense";

import { PRODUCTS_COLLECTION } from "@/lib/typesense/client";
import { createProductsCollection } from "@/lib/typesense/schema";

/**
 * Provisions the products collection (with the `ts/all-MiniLM-L12-v2`
 * auto-embedding field) in one call. Idempotent: returns 409 if the collection
 * already exists rather than erroring hard.
 *
 * Note: the first time this model is used, Typesense downloads its weights on
 * demand, so this request (and the first import) can take noticeably longer.
 */
export async function POST() {
  try {
    const collection = await createProductsCollection();
    return NextResponse.json(
      {
        status: "created",
        collection: {
          name: collection.name,
          num_documents: collection.num_documents,
          fields_count: collection.fields?.length ?? 0,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Errors.ObjectAlreadyExists) {
      return NextResponse.json(
        { error: "Collection already exists", name: PRODUCTS_COLLECTION },
        { status: 409 },
      );
    }

    console.error("Failed to create Typesense collection", error);
    return NextResponse.json(
      {
        error: "Failed to create collection",
        ...(process.env.NODE_ENV !== "production" && error instanceof Error
          ? { detail: error.message }
          : {}),
      },
      { status: 502 },
    );
  }
}
