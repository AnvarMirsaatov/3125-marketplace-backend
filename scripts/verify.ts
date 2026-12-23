import { env } from "../src/config.js";
import { products } from "../prisma/catalog.js";
import assert from "node:assert/strict";
const api = new URL("/api/v1/", env.PUBLIC_BASE_URL);
const images = new Set();
for (const p of products) {
  const response = await fetch(new URL("products/" + p.slug, api), {
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(response.status, 200, p.slug);
  const { data } = (await response.json()) as {
    data: { images: { url: string }[] };
  };
  assert.ok(data.images.length >= 3, p.slug);
  for (const item of data.images) {
    const url = new URL(item.url);
    assert.equal(url.origin, api.origin);
    const file = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    assert.ok(
      file.ok &&
        file.headers.get("content-type")?.startsWith("image/") &&
        (await file.arrayBuffer()).byteLength > 0,
      item.url,
    );
    images.add(item.url);
  }
}
assert.ok(images.size >= 120);
console.log(products.length, "products and", images.size, "images verified");
