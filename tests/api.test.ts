import { it, expect, afterAll } from "vitest";
import supertest from "supertest";
import { app } from "../src/app.js";

import { db } from "../src/db.js";
import { exercise } from "./scenarios.mjs";
import { discount } from "../src/pricing.js";
import { next } from "../src/modules/orders.js";
it("redirects the root URL to Swagger", async () => {
  await supertest(app).get("/").expect(302).expect("Location", "/api/docs");
});

it("calculates discounts with decimals", () => {
  expect(discount("19.99", "39.98")).toBe(50);
  expect(discount("9.01", null)).toBe(0);
});
it("terminal states have no transitions", () => {
  expect(next.CANCELLED).toEqual([]);
  expect(next.DELIVERED).toEqual([]);
});
it("runs the store flow on an isolated PostgreSQL database", async () => {
  if (
    process.env.NODE_ENV !== "test" ||
    !process.env.TEST_DATABASE_URL ||
    process.env.DATABASE_URL !== process.env.TEST_DATABASE_URL ||
    !new URL(process.env.DATABASE_URL).pathname.endsWith("_test")
  )
    throw Error("Run npm test");
  await exercise(
    async (
      method: string,
      path: string,
      body: object,
      headers: Record<string, string>,
    ) => {
      const client = supertest(app);
      const req =
        client[
          method.toLowerCase() as "get" | "post" | "patch" | "delete" | "put"
        ](path).set(headers);
      const result = await (body ? req.send(body) : req);
      return {
        status: result.status,
        body: Buffer.isBuffer(result.body)
          ? result.body.toString()
          : result.body,
        cookie: result.headers["set-cookie"]?.[0]?.split(";")[0],
      };
    },
  );
}, 90000);
afterAll(async () => {
  await db.$disconnect();
});
it("rejects fake image bytes and re-encodes a real PNG", async () => {
  if (
    process.env.NODE_ENV !== "test" ||
    !process.env.TEST_DATABASE_URL ||
    process.env.DATABASE_URL !== process.env.TEST_DATABASE_URL ||
    !new URL(process.env.DATABASE_URL).pathname.endsWith("_test")
  )
    throw Error("Run npm test");
  const api = supertest(app);
  const login = await api
    .post("/api/v1/auth/login")
    .send({
      email: process.env.TEST_EMAIL,
      password: process.env.TEST_PASSWORD,
    })
    .expect(200);
  const token = "Bearer " + login.body.data.accessToken;
  const upload = (bytes: Buffer) =>
    api
      .post("/api/v1/users/me/avatar")
      .set("Authorization", token)
      .attach("avatar", bytes, "image.png");
  await upload(Buffer.from("invalid")).expect(422);
  const sharp = (await import("sharp")).default;
  const png = await sharp({
    create: { width: 24, height: 24, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const response = await upload(png).expect(201);
  await api
    .get(new URL(response.body.data.avatar).pathname)
    .expect("Content-Type", /webp/)
    .expect(200);
  await api
    .delete("/api/v1/users/me/avatar")
    .set("Authorization", token)
    .expect(200);
});
