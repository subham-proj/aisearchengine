import { beforeEach, describe, expect, it, vi } from "vitest";
import { Errors } from "typesense";

const health = { retrieve: vi.fn() };
const debug = { retrieve: vi.fn() };
const collectionRetrieve = vi.fn();

vi.mock("@/lib/typesense/client", () => ({
  PRODUCTS_COLLECTION: "products",
  getTypesenseClient: () => ({
    health,
    debug,
    collections: () => ({ retrieve: collectionRetrieve }),
  }),
}));

import { GET } from "@/app/api/health/route";

beforeEach(() => {
  health.retrieve.mockReset().mockResolvedValue({ ok: true });
  debug.retrieve.mockReset().mockResolvedValue({ version: "27.0" });
  collectionRetrieve
    .mockReset()
    .mockResolvedValue({ name: "products", num_documents: 1000 });
});

describe("GET /api/health", () => {
  it("503s when Typesense is unreachable", async () => {
    health.retrieve.mockRejectedValue(new Error("ECONNREFUSED"));
    const res = await GET();
    expect(res.status).toBe(503);
  });

  it("503s when the API key is invalid", async () => {
    debug.retrieve.mockRejectedValue(new Error("401"));
    const res = await GET();
    expect(res.status).toBe(503);
  });

  it("reports degraded when the collection is missing", async () => {
    collectionRetrieve.mockRejectedValue(new Errors.ObjectNotFound("missing"));
    const res = await GET();
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ status: "degraded" });
  });

  it("reports degraded when the collection is empty", async () => {
    collectionRetrieve.mockResolvedValue({
      name: "products",
      num_documents: 0,
    });
    const res = await GET();
    const body = await res.json();
    expect(body.status).toBe("degraded");
  });

  it("reports ok when everything is healthy", async () => {
    const res = await GET();
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.status).toBe("ok");
  });
});
