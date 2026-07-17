// Seeds the Typesense products collection from products.jsonl.
//
// Usage: node --env-file=.env scripts/seed-typesense.mjs
//
// Creates the collection (with the ts/all-MiniLM-L12-v2 auto-embedding field)
// if it does not exist, then imports every product with action "upsert" so the
// script is safe to re-run. Embeddings are generated server-side during import,
// so the first run can be slow (the model downloads on demand).
//
// This is a standalone dev convenience — it deliberately duplicates a little
// client/schema config rather than importing from src/ (which uses the "@/"
// path alias that plain Node cannot resolve).

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Typesense from "typesense";

const PROJECT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const host = process.env.TYPESENSE_HOST;
const apiKey = process.env.TYPESENSE_API_KEY;
const port = Number(process.env.TYPESENSE_PORT ?? 80);
const protocol = process.env.TYPESENSE_PROTOCOL ?? "http";
const collectionName = process.env.TYPESENSE_COLLECTION_NAME ?? "products";
const embeddingModel =
  process.env.TYPESENSE_EMBEDDING_MODEL ?? "ts/all-MiniLM-L12-v2";

if (!host || !apiKey) {
  console.error(
    "Missing TYPESENSE_HOST or TYPESENSE_API_KEY.\n" +
      "Run with: node --env-file=.env scripts/seed-typesense.mjs",
  );
  process.exit(1);
}

const client = new Typesense.Client({
  nodes: [{ host, port, protocol }],
  apiKey,
  connectionTimeoutSeconds: 300,
});

const schema = {
  name: collectionName,
  fields: [
    { name: "product_id", type: "string" },
    { name: "product_name", type: "string" },
    { name: "product_image", type: "string", index: false, optional: true },
    { name: "product_category", type: "string", facet: true },
    { name: "description", type: "string" },
    { name: "price", type: "float" },
    { name: "avgrating", type: "float" },
    { name: "rating_count", type: "int32" },
    {
      name: "embedding",
      type: "float[]",
      embed: {
        from: ["product_name", "description", "product_category"],
        model_config: { model_name: embeddingModel },
      },
    },
  ],
  default_sorting_field: "rating_count",
};

async function ensureCollection() {
  try {
    await client.collections(collectionName).retrieve();
    console.log(`Collection "${collectionName}" already exists — skipping create.`);
  } catch {
    console.log(
      `Creating collection "${collectionName}" (first run downloads the embedding model)...`,
    );
    await client.collections().create(schema);
    console.log("Collection created.");
  }
}

function loadDocuments() {
  const raw = readFileSync(join(PROJECT_ROOT, "products.jsonl"), "utf-8");
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const doc = JSON.parse(line);
      // Map product_id -> id so re-imports upsert the same document.
      return { id: doc.product_id, ...doc };
    });
}

async function importDocuments(documents) {
  const BATCH_SIZE = 100;
  let succeeded = 0;
  let failed = 0;
  const failureSamples = [];

  for (let i = 0; i < documents.length; i += BATCH_SIZE) {
    const batch = documents.slice(i, i + BATCH_SIZE);
    const results = await client
      .collections(collectionName)
      .documents()
      .import(batch, { action: "upsert" });

    for (const result of results) {
      if (result.success) {
        succeeded += 1;
      } else {
        failed += 1;
        if (failureSamples.length < 5) failureSamples.push(result);
      }
    }
    console.log(`  imported ${Math.min(i + BATCH_SIZE, documents.length)}/${documents.length}`);
  }

  return { succeeded, failed, failureSamples };
}

await ensureCollection();

const documents = loadDocuments();
console.log(
  `Importing ${documents.length} documents (embeddings generated server-side)...`,
);
const { succeeded, failed, failureSamples } = await importDocuments(documents);

console.log(`Done. ${succeeded} succeeded, ${failed} failed.`);
if (failureSamples.length) {
  console.error("Sample failures:", failureSamples);
}
process.exit(failed > 0 ? 1 : 0);
