import { z } from "zod";
import {
  route,
  check,
  page,
  safe,
  newest,
  windowOf,
  list,
  text,
  uuid,
} from "../core.js";
import { db, money } from "../db.js";
import { discount } from "../pricing.js";
import { include, present, visible } from "./catalog.js";
import { alertSaved } from "./orders.js";
const slug = text.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const base = z.strictObject({
  name: text,
  slug,
  description: z.string().trim().min(1).max(10000),
  isActive: z.boolean().optional(),
});
const taxonomy = base.extend({
  image: z
    .url({ protocol: /^https?$/ })
    .nullable()
    .optional(),
});
for (const brand of [false, true]) {
  const path = brand ? "/admin/brands" : "/admin/categories";
  route("get", path, "List " + path, { query: page }, async ({ q }) => {
    const args = {
      orderBy: newest,
      ...windowOf(q.page),
      include: { _count: { select: { products: true } } },
    };
    const rows = brand
      ? await db.brand.findMany(args)
      : await db.category.findMany(args);
    return list(
      rows.map(({ _count, ...x }) => ({
        ...x,
        productsCount: _count.products,
      })),
      brand ? await db.brand.count() : await db.category.count(),
      q.page,
    );
  });
  route("get", path + "/:id", "Get " + path, {}, async ({ id }) =>
    brand
      ? db.brand.findUniqueOrThrow({ where: { id } })
      : db.category.findUniqueOrThrow({ where: { id } }),
  );
  route(
    "post",
    path,
    "Create " + path,
    { body: taxonomy },
    async ({ body: data, tx }) =>
      brand ? tx.brand.create({ data }) : tx.category.create({ data }),
  );
  route(
    "patch",
    path + "/:id",
    "Edit " + path,
    { body: taxonomy.partial() },
    async ({ body: data, id, tx }) =>
      brand
        ? tx.brand.update({ where: { id }, data })
        : tx.category.update({ where: { id }, data }),
  );
  route(
    "delete",
    path + "/:id",
    "Delete only when unused",
    {},
    async ({ id, tx }) => {
      check(
        !(await tx.product.count({
          where: brand ? { brandId: id } : { categoryId: id },
        })),
        409,
        "Products reference this record",
      );
      return brand
        ? tx.brand.delete({ where: { id } })
        : tx.category.delete({ where: { id } });
    },
  );
}
const price = z.number().positive().max(9999999999.99).multipleOf(0.01);
const form = base.extend({
  categoryId: uuid,
  brandId: uuid,
  price,
  oldPrice: price.nullable().optional(),
  stock: z.number().int().min(0).max(100000000),
  shortDescription: text,
  specifications: z.record(text, z.union([text, z.number(), z.boolean()])),
});
route(
  "get",
  "/admin/products/:id",
  "Inspect product",
  {},
  async ({ id, uid }) =>
    present(
      await db.product.findUniqueOrThrow({
        where: { id },
        include: include(uid),
      }),
    ),
);
route(
  "post",
  "/admin/products",
  "Create product then upload images",
  { body: form },
  async ({ tx, body }) => {
    check(
      !body.oldPrice || body.oldPrice > body.price,
      422,
      "Old price must be higher",
    );
    return tx.product.create({
      data: { ...body, discount: discount(body.price, body.oldPrice) },
    });
  },
);
route(
  "patch",
  "/admin/products/:id",
  "Edit price, availability or specifications",
  { body: form.partial() },
  async ({ id, body, tx }) => {
    const old = await tx.product.findUniqueOrThrow({
      where: { id, deletedAt: null },
    });
    const price = money(body.price ?? old.price),
      oldPrice = body.oldPrice === undefined ? old.oldPrice : body.oldPrice;
    check(!oldPrice || price.lt(oldPrice), 422, "Old price must be higher");
    const p = await tx.product.update({
      where: { id },
      data: { ...body, discount: discount(price, oldPrice) },
    });
    if (p.isActive && price.lt(old.price))
      await alertSaved(tx, id, p.name, "PRICE_DROPPED");
    if (p.isActive && !old.stock && p.stock)
      await alertSaved(tx, id, p.name, "PRODUCT_BACK_IN_STOCK");
    return p;
  },
);
route(
  "delete",
  "/admin/products/:id",
  "Archive product",
  {},
  async ({ id, tx }) =>
    tx.product.update({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date(), isActive: false },
    }),
);
route(
  "get",
  "/admin/users",
  "Search accounts",
  { query: page.extend({ search: text.optional() }) },
  async ({ q }) => {
    const filter = { contains: q.search, mode: "insensitive" as const },
      where = q.search ? { OR: [{ fullName: filter }, { email: filter }] } : {};
    return list(
      await db.user.findMany({
        where,
        select: safe,
        orderBy: newest,
        ...windowOf(q.page),
      }),
      await db.user.count({ where }),
      q.page,
    );
  },
);
route("get", "/admin/users/:id", "Account details", {}, async ({ id }) =>
  db.user.findUniqueOrThrow({ where: { id }, select: safe }),
);
for (const field of ["role", "status"]) {
  route(
    "patch",
    "/admin/users/:id/" + field,
    "Change " + field + " and invalidate sessions",
    {
      body:
        field === "role"
          ? z.strictObject({ role: z.enum(["ADMIN", "USER"]) })
          : z.strictObject({ isBlocked: z.boolean() }),
    },
    async ({ tx, uid, id, body }) => {
      check(uid !== id, 409, "Cannot change own privileges");
      const target = await tx.user.findUniqueOrThrow({ where: { id } });
      if (target.role === "ADMIN" && !target.isBlocked)
        check(
          (await tx.user.count({
            where: { isBlocked: false, role: "ADMIN" },
          })) > 1,
          409,
          "Last active admin",
        );
      await tx.refreshToken.deleteMany({ where: { userId: id } });
      return tx.user.update({
        where: { id },
        data: { ...body, version: { increment: 1 } },
        select: safe,
      });
    },
  );
}
route(
  "get",
  "/admin/dashboard",
  "Sales, inventory and account metrics",
  {},
  async () => {
    const [
      totalUsers,
      activeUsers,
      totalProducts,
      activeProducts,
      totalCategories,
      groups,
      revenue,
      recentOrders,
      top,
      mostLikedProducts,
      lowStockProducts,
      outOfStockProducts,
    ] = await Promise.all([
      db.user.count(),
      db.user.count({ where: { isBlocked: false } }),
      db.product.count({ where: { deletedAt: null } }),
      db.product.count({ where: visible }),
      db.category.count(),
      db.order.groupBy({ by: ["orderStatus"], _count: true }),
      db.order.aggregate({
        where: { paymentStatus: "PAID", orderStatus: { not: "CANCELLED" } },
        _sum: { totalPrice: true },
      }),
      db.order.findMany({
        orderBy: newest,
        take: 10,
        omit: { fingerprint: true, key: true },
      }),
      db.orderItem.groupBy({
        by: ["productId"],
        where: { order: { orderStatus: "DELIVERED" } },
        _sum: { quantity: true },
        orderBy: { _sum: { quantity: "desc" } },
        take: 10,
      }),
      db.product.findMany({
        where: visible,
        orderBy: [{ likesCount: "desc" }, ...newest],
        take: 10,
      }),
      db.product.findMany({
        where: { ...visible, stock: { gt: 0, lte: 5 } },
        orderBy: { stock: "asc" },
        take: 10,
      }),
      db.product.findMany({
        where: { ...visible, stock: 0 },
        orderBy: newest,
        take: 10,
      }),
    ]);
    const products = await db.product.findMany({
      where: { id: { in: top.map((x) => x.productId) } },
      select: { name: true, id: true },
    });
    const counts = Object.fromEntries(
      groups.map((x) => [x.orderStatus, x._count]),
    );
    return {
      totalUsers,
      activeUsers,
      totalProducts,
      activeProducts,
      inactiveProducts: totalProducts - activeProducts,
      totalCategories,
      totalOrders: groups.reduce((n, x) => n + x._count, 0),
      pendingOrders: counts.PENDING ?? 0,
      confirmedOrders: counts.CONFIRMED ?? 0,
      processingOrders: counts.PROCESSING ?? 0,
      shippedOrders: counts.SHIPPED ?? 0,
      deliveredOrders: counts.DELIVERED ?? 0,
      cancelledOrders: counts.CANCELLED ?? 0,
      confirmedRevenue: revenue._sum.totalPrice ?? "0",
      recentOrders,
      mostSoldProducts: top.map((x) => ({
        ...products.find((p) => p.id === x.productId),
        sold: x._sum.quantity,
      })),
      mostLikedProducts,
      lowStockProducts,
      outOfStockProducts,
    };
  },
);
route(
  "get",
  "/admin/dashboard/chart",
  "UTC orders and paid revenue",
  {
    query: z.strictObject({
      period: z.enum(["7d", "30d", "12m"]).default("7d"),
    }),
  },
  async ({ q }) => {
    const unit = q.period === "12m" ? "month" : "day",
      n = parseInt(q.period) - 1;
    return db.$queryRaw`WITH bins AS (SELECT date_trunc(${unit}::text, now() AT TIME ZONE 'UTC') - i * ('1 ' || ${unit}::text)::interval AS start FROM generate_series(0,${n}::int) i)
 SELECT b.start AS date,count(o.id)::int AS orders,coalesce(sum(o."totalPrice") FILTER(WHERE o."paymentStatus"='PAID' AND o."orderStatus"<>'CANCELLED'),0) AS revenue FROM bins b LEFT JOIN "Order" o ON o."createdAt">=b.start AND o."createdAt"<b.start+('1 '||${unit}::text)::interval GROUP BY b.start ORDER BY b.start`;
  },
);
