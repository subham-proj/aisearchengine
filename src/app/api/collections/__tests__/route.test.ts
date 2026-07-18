import { beforeEach, describe, expect, it, vi } from "vitest";
import { Errors } from "typesense";

vi.mock("@/lib/typesense/client", () => ({ PRODUCTS_COLLECTION: "products" }));
vi.mock("@/lib/typesense/schema", () => ({
  createProductsCollection: vi.fn(),
}));

import { POST } from "@/app/api/collections/route";
import { createProductsCollection } from "@/lib/typesense/schema";

beforeEach(() => {
  vi.mocked(createProductsCollection).mockReset();
});

describe("POST /api/collections", () => {
  it("201s when the collection is created", async () => {
    vi.mocked(createProductsCollection).mockResolvedValue({
      name: "products",
      num_documents: 0,
      fields: [{ name: "price" }],
    } as never);

    const res = await POST();
    expect(res.status).toBe(201);
    await expect(res.json()).resolves.toMatchObject({ status: "created" });
  });

  it("409s when the collection already exists", async () => {
    vi.mocked(createProductsCollection).mockRejectedValue(
      new Errors.ObjectAlreadyExists("exists"),
    );
    const res = await POST();
    expect(res.status).toBe(409);
  });

  it("502s on an unexpected error", async () => {
    vi.mocked(createProductsCollection).mockRejectedValue(new Error("down"));
    const res = await POST();
    expect(res.status).toBe(502);
  });
});
