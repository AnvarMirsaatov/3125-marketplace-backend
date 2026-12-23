import assert from "node:assert/strict";
import { readFile, unlink } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { randomUUID, createHash } from "node:crypto";
import jwt from "jsonwebtoken";
export async function exercise(request) {
  let count = 0;
  async function call(method, path, status = 200, token, body, headers = {}) {
    const r = await request(method, "/api/v1" + path, body, {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...headers,
    });
    assert.equal(
      r.status,
      status,
      method + " " + path + " got " + r.status + " " + (r.body?.message ?? ""),
    );
    assert.equal(r.body.success, status < 400);
    count++;
    return r.body;
  }
  const catalog = await call("GET", "/products");
  assert.equal(catalog.data.length, 10);
  console.log("Catalogue", catalog.pagination);
  const p = catalog.data[0];
  assert.equal(p.isLiked, false);
  assert.equal((await call("GET", "/products/" + p.slug)).data.id, p.id);
  const pages = [...catalog.data];
  for (let i = 2; i <= 4; i++)
    pages.push(...(await call("GET", "/products?page=" + i)).data);
  assert.equal(new Set(pages.map((p) => p.id)).size, 40);
  for (const item of pages) {
    assert.ok(item.images.length >= 3);
    for (const img of item.images) {
      const r = await request("GET", new URL(img.url).pathname);
      assert.equal(r.status, 200);
      assert.match(r.body, /<svg/);
      count++;
    }
  }
  console.log("All 120 image requests OK");
  await call("GET", "/products?page=0", 422);
  assert.equal(
    (await call("GET", "/products?category=headsets")).pagination.totalItems,
    5,
  );
  assert.equal(
    (await call("GET", "/products?search=NEXORA")).pagination.totalItems,
    8,
  );
  const sorted = (
    await call(
      "GET",
      "/products?sort=price_asc&minPrice=20&maxPrice=100&inStock=true",
    )
  ).data;
  assert.ok(
    sorted.length &&
      sorted.every(
        (x, i) =>
          Number(x.price) >= 20 &&
          Number(x.price) <= 100 &&
          (!i || Number(sorted[i - 1].price) <= Number(x.price)),
      ),
  );
  for (const [method, path] of [
    ["PUT", "/likes/" + p.id],
    ["PUT", "/bookmarks/" + p.id],
    ["POST", "/cart/items"],
    ["POST", "/orders/checkout"],
  ])
    await call(method, path, 401);
  const password = randomUUID(),
    email = randomUUID() + "@example.test",
    form = {
      email,
      password,
      fullName: "Test buyer",
      confirmPassword: password,
    };
  await call("POST", "/auth/register", 422, null, { ...form, role: "ADMIN" });
  const user = (await call("POST", "/auth/register", 201, null, form)).data;
  assert.equal(user.passwordHash, undefined);
  await call("POST", "/auth/register", 409, null, form);
  await call("POST", "/auth/login", 401, null, {
    email,
    password: randomUUID(),
  });
  const login = await request("POST", "/api/v1/auth/login", {
    email,
    password,
  });
  assert.equal(login.status, 200);
  const headers = {
    Cookie: login.cookie,
    Origin: process.env.FRONTEND_URL,
    "X-CSRF": "1",
  };
  await call("POST", "/auth/refresh", 403, null, null, {
    Cookie: login.cookie,
  });
  const refreshed = await request(
    "POST",
    "/api/v1/auth/refresh",
    null,
    headers,
  );
  assert.equal(refreshed.status, 200);
  await call("POST", "/auth/refresh", 401, null, null, headers);
  headers.Cookie = refreshed.cookie;
  await call("POST", "/auth/logout", 200, null, null, headers);
  await call("POST", "/auth/refresh", 401, null, null, headers);
  const token = refreshed.body.data.accessToken;
  await call(
    "GET",
    "/auth/me",
    401,
    jwt.sign({ sub: user.id, v: 0 }, process.env.JWT_ACCESS_SECRET, {
      expiresIn: -10,
    }),
  );
  await call("GET", "/admin/users", 403, token);
  const sign = async (prefix) =>
    (
      await call("POST", "/auth/login", 200, null, {
        email: process.env[prefix + "_EMAIL"],
        password: process.env[prefix + "_PASSWORD"],
      })
    ).data.accessToken;
  const admin = await sign("ADMIN"),
    second = await sign("TEST");
  console.log("Authentication and role checks OK");
  const address = (
    await call("POST", "/addresses", 201, token, {
      address: "Tashkent",
      isDefault: true,
    })
  ).data;
  await call("DELETE", "/addresses/" + address.id, 404, second);
  await call("PATCH", "/addresses/" + address.id, 200, token, {
    address: "Tashkent 2",
  });
  for (const kind of ["likes", "bookmarks"]) {
    const path = "/" + kind + "/" + p.id;
    for (let i = 0; i < 2; i++) await call("PUT", path, 200, token);
    assert.equal(
      (await call("GET", "/" + kind, 200, token)).pagination.totalItems,
      1,
    );
    assert.equal(
      (await call("GET", "/" + kind, 200, second)).pagination.totalItems,
      0,
    );
    for (let i = 0; i < 2; i++) await call("DELETE", path, 200, token);
    assert.equal(
      (await call("GET", "/" + kind, 200, token)).pagination.totalItems,
      0,
    );
  }
  const slug = "test-" + randomUUID();
  const cat = (
    await call("POST", "/admin/categories", 201, admin, {
      name: slug,
      slug,
      description: "Integration case",
    })
  ).data;
  const product = (
    await call("POST", "/admin/products", 201, admin, {
      name: slug,
      slug,
      description: "Gaming controller",
      shortDescription: "Controller",
      price: 30,
      oldPrice: 40,
      stock: 1,
      specifications: { Color: "Grey" },
      categoryId: cat.id,
      brandId: p.brandId,
    })
  ).data;
  const id = product.id,
    productPath = "/admin/products/" + id;
  await call("DELETE", "/admin/categories/" + cat.id, 409, admin);
  await call("PUT", "/bookmarks/" + id, 200, token);
  await call("PATCH", productPath, 200, admin, { price: 20 });
  assert.equal(
    (await call("GET", "/notifications", 200, token)).data[0].type,
    "PRICE_DROPPED",
  );
  await call("POST", "/products/" + id + "/reviews", 403, token, {
    rating: 5,
    comment: "Great",
  });
  const add = (t, quantity = 1, status = 201, productId = id) =>
    call("POST", "/cart/items", status, t, { productId, quantity });
  await add(token, 0, 422);
  await add(token, 2, 409);
  const item = (await add(token, 1, 201, p.id)).data.items[0];
  await call("PATCH", "/cart/items/" + item.id, 200, token, { quantity: 2 });
  await call("DELETE", "/cart/items/" + item.id, 404, second);
  await call("DELETE", "/cart/items/" + item.id, 200, token);
  await add(token);
  await add(second);
  const orderForm = {
    phone: "+998901234567",
    customerName: "Test Buyer",
    deliveryAddress: "Tashkent",
  };
  const key = randomUUID();
  const order = (t, k) =>
    request("POST", "/api/v1/orders/checkout", orderForm, {
      Authorization: "Bearer " + t,
      "Idempotency-Key": k,
    });
  const results = await Promise.all([order(token, key), order(second, key)]);
  assert.deepEqual(results.map((x) => x.status).sort(), [201, 409]);
  const winner = results[0].status === 201 ? token : second,
    loser = winner === token ? second : token;
  const original = results.find((x) => x.status === 201).body.data;
  assert.equal(original.paymentStatus, "UNPAID");
  assert.equal(Number(original.totalPrice), 20);
  assert.equal((await order(winner, key)).body.data.id, original.id);
  await call("GET", "/orders/" + original.id, 404, loser);
  for (let i = 0; i < 2; i++)
    await call("PATCH", "/orders/" + original.id + "/cancel", 200, winner);
  assert.equal((await call("GET", productPath, 200, admin)).data.stock, 1);
  const next = (await order(loser, randomUUID())).body.data;
  await call("PATCH", "/admin/orders/" + next.id + "/status", 409, admin, {
    orderStatus: "DELIVERED",
  });
  for (const orderStatus of ["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"])
    await call("PATCH", "/admin/orders/" + next.id + "/status", 200, admin, {
      orderStatus,
    });
  await call("PATCH", "/orders/" + next.id + "/cancel", 409, loser);
  const review = (
    await call("POST", "/products/" + id + "/reviews", 201, loser, {
      rating: 5,
      comment: "Great",
    })
  ).data;
  await call("PATCH", "/reviews/" + review.id, 200, loser, { rating: 4 });
  assert.equal(
    Number((await call("GET", productPath, 200, admin)).data.rating),
    4,
  );
  await call("DELETE", "/admin/reviews/" + review.id, 200, admin);
  assert.ok(
    (await call("GET", "/notifications", 200, loser)).data.some(
      (n) => n.type === "ORDER_CONFIRMED",
    ),
  );
  await call("PATCH", "/notifications/read-all", 200, loser);
  assert.equal(
    (await call("GET", "/users/me/counters", 200, loser)).data
      .unreadNotificationsCount,
    0,
  );
  assert.equal(
    Number(
      (await call("GET", "/admin/dashboard", 200, admin)).data.confirmedRevenue,
    ),
    0,
  );
  for (const period of ["7d", "30d", "12m"])
    assert.equal(
      (await call("GET", "/admin/dashboard/chart?period=" + period, 200, admin))
        .data.length,
      parseInt(period),
    );
  await call("DELETE", productPath, 200, admin);
  await call("GET", "/products/" + slug, 404);
  await call("PATCH", "/admin/users/" + user.id + "/status", 200, admin, {
    isBlocked: true,
  });
  await call("GET", "/auth/me", 401, token);
  await call("PATCH", "/admin/users/" + user.id + "/status", 200, admin, {
    isBlocked: false,
  });
  const adminId = (await call("GET", "/users/me", 200, admin)).data.id;
  await call("PATCH", "/admin/users/" + adminId + "/role", 409, admin, {
    role: "USER",
  });
  await call("PATCH", "/admin/users/" + user.id + "/role", 200, admin, {
    role: "ADMIN",
  });
  await call("PATCH", "/admin/users/" + user.id + "/role", 200, admin, {
    role: "USER",
  });
  const reLogin = async (password) =>
    (await call("POST", "/auth/login", 200, null, { email, password })).data
      .accessToken;
  const current = await reLogin(password);
  await call("PATCH", "/users/me", 200, current, { fullName: "Updated name" });
  await call("POST", "/auth/forgot-password", 200, null, { email });
  const file =
    ".mail/test/" + createHash("sha256").update(email).digest("hex") + ".txt";
  let link;
  for (let i = 0; i < 100 && !link; i++) {
    link = await readFile(file, "utf8").catch(() => null);
    if (!link) await wait(20);
  }
  assert.ok(link);
  await unlink(file);
  const reset = {
    token: new URL(link).hash.split("=")[1],
    password: randomUUID(),
  };
  reset.confirmPassword = reset.password;
  await call("POST", "/auth/reset-password", 200, null, reset);
  await call("POST", "/auth/reset-password", 400, null, reset);
  await call("GET", "/users/me", 401, current);
  const active = await reLogin(reset.password);
  await call("PATCH", "/auth/change-password", 200, active, {
    currentPassword: reset.password,
    password,
    confirmPassword: password,
  });
  await call("GET", "/users/me", 401, active);
  await reLogin(password);
  const spec = (await request("GET", "/api/docs/openapi.json")).body;
  assert.equal(Object.values(spec.paths).flatMap(Object.keys).length, 77);
  console.log(
    count,
    "checked responses plus order concurrency, refresh rotation and replay",
  );
}
