import { randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import {
  route,
  check,
  uuid,
  text,
  phone,
  page,
  newest,
  windowOf,
  list,
} from "../core.js";
import { db, money, atomic, type Tx } from "../db.js";
import { Status, type Order } from "../generated/client.js";
import { include, present, product, visible } from "./catalog.js";
const quantity = z.number().int().positive().max(1000000);
const rows = (tx: Tx, userId: string) =>
  tx.cartItem.findMany({
    where: { cart: { userId } },
    include: { product: { include: include(userId) } },
    orderBy: { productId: "asc" },
  });
async function cart(tx: Tx, uid: string) {
  const items = (await rows(tx, uid)).map(
    ({ product, quantity, id, productId }) => {
      const p = present(product);
      return {
        id,
        productId,
        quantity,
        product:
          p.available ||
          (p.isActive &&
            !p.deletedAt &&
            p.category.isActive &&
            p.brand.isActive)
            ? p
            : null,
        available: p.available && quantity <= p.stock,
        totalPrice: p.price.times(quantity),
      };
    },
  );
  let subtotal = money(0),
    totalPrice = money(0),
    cartItemsCount = 0;
  for (const item of items) {
    cartItemsCount += item.quantity;
    if (!item.available || !item.product) continue;
    subtotal = subtotal.plus(
      (item.product.oldPrice ?? item.product.price).times(item.quantity),
    );
    totalPrice = totalPrice.plus(item.totalPrice);
  }
  return {
    items,
    cartItemsCount,
    subtotal,
    discount: subtotal.minus(totalPrice),
    totalPrice,
    currency: "USD",
    deliveryPrice: money(0),
  };
}
route("get", "/cart", "Cart with available totals", {}, async ({ uid }) =>
  cart(db, uid),
);
route(
  "post",
  "/cart/items",
  "Increment cart quantity",
  { body: z.strictObject({ productId: uuid, quantity: quantity.default(1) }) },
  async ({ uid, body }) =>
    atomic(async (tx) => {
      const p = await product(tx, body.productId);
      const { id: cartId } = await tx.cart.upsert({
        where: { userId: uid },
        create: { userId: uid },
        update: {},
      });
      const row = await tx.cartItem.upsert({
        where: { cartId_productId: { cartId, productId: p.id } },
        create: { cartId, ...body },
        update: { quantity: { increment: body.quantity } },
      });
      check(
        row.quantity <= p.stock && row.quantity <= 1000000,
        409,
        "Insufficient stock",
      );
      return cart(tx, uid);
    }),
);
route(
  "patch",
  "/cart/items/:id",
  "Set cart item quantity",
  { body: z.strictObject({ quantity }) },
  async ({ uid, id, body }) =>
    atomic(async (tx) => {
      const row = await tx.cartItem.update({
        where: { id, cart: { userId: uid } },
        data: body,
      });
      check(
        (await product(tx, row.productId)).stock >= body.quantity,
        409,
        "Insufficient stock",
      );
      return cart(tx, uid);
    }),
);
route(
  "delete",
  "/cart/items/:id",
  "Remove cart item",
  {},
  async ({ uid, id }) =>
    db.cartItem.delete({ where: { id, cart: { userId: uid } } }),
);
route("delete", "/cart", "Clear cart", {}, async ({ uid }) =>
  db.cartItem.deleteMany({ where: { cart: { userId: uid } } }),
);
export async function alertSaved(
  tx: Tx,
  productId: string,
  name: string,
  type: "PRICE_DROPPED" | "PRODUCT_BACK_IN_STOCK",
) {
  const title =
    type === "PRICE_DROPPED" ? "Narx tushdi" : "Mahsulot yana mavjud";
  await tx.$executeRaw`INSERT INTO "Notification" ("id","userId","type","title","message","relatedProductId","updatedAt") SELECT gen_random_uuid()::text,"userId",${type}::"Event",${title},${name},${productId},CURRENT_TIMESTAMP FROM "Bookmark" WHERE "productId"=${productId}`;
}
async function notify(tx: Tx, o: Omit<Order, "key" | "fingerprint">) {
  await tx.notification.create({
    data: {
      userId: o.userId,
      type:
        o.orderStatus === "CONFIRMED"
          ? "ORDER_CONFIRMED"
          : "ORDER_STATUS_CHANGED",
      title: "Buyurtma " + o.orderNumber,
      message: o.orderStatus,
      relatedOrderId: o.id,
    },
  });
}
const form = z.strictObject({
  customerName: text,
  phone,
  deliveryAddress: text,
  paymentMethod: z.literal("CASH").default("CASH"),
});
const withItems = { items: true };
const omit = { key: true, fingerprint: true } as const;
async function checkout(
  tx: Tx,
  userId: string,
  key: string,
  body: z.output<typeof form>,
) {
  const fingerprint = createHash("sha256")
    .update(JSON.stringify(body))
    .digest("hex");
  const previous = await tx.order.findUnique({
    where: { userId_key: { userId, key } },
    include: withItems,
  });
  if (previous) {
    check(
      previous.fingerprint === fingerprint,
      409,
      "Key used for different request",
    );
    return previous;
  }
  const { items, subtotal, discount, deliveryPrice, totalPrice, currency } =
    await cart(tx, userId);
  check(items.length, 409, "Empty cart");
  for (const item of items) {
    check(item.available, 409, "Insufficient stock");
    const updated = await tx.product.updateMany({
      where: { ...visible, id: item.productId, stock: { gte: item.quantity } },
      data: { stock: { decrement: item.quantity } },
    });
    check(updated.count === 1, 409, "Stock changed");
  }
  const order = await tx.order.create({
    data: {
      ...body,
      userId,
      key,
      fingerprint,
      orderNumber: "UE-" + randomUUID(),
      subtotal,
      discount,
      deliveryPrice,
      totalPrice,
      currency,
      items: {
        create: items.map(({ product, productId, quantity, totalPrice }) => ({
          productId,
          productName: product!.name,
          productImage: product!.mainImage,
          price: product!.price,
          quantity,
          totalPrice,
        })),
      },
    },
    include: withItems,
  });
  await tx.cartItem.deleteMany({
    where: { id: { in: items.map((x) => x.id) }, cart: { userId } },
  });
  await notify(tx, order);
  return order;
}
route(
  "post",
  "/orders/checkout",
  "Order the full cart, reuse key on retry",
  { body: form },
  async ({ body, uid, req }) => {
    const key = text.min(8).parse(req.get("Idempotency-Key"));
    const result = await atomic((tx) => checkout(tx, uid, key, body));
    return { ...result, key: undefined, fingerprint: undefined };
  },
);
export const next: Record<Status, Status[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["SHIPPED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};
async function transition(
  tx: Tx,
  id: string,
  orderStatus: Status,
  userId?: string,
) {
  const order = await tx.order.findFirstOrThrow({
    where: { id, userId },
    include: withItems,
    omit,
  });
  if (order.orderStatus === orderStatus) return order;
  check(
    next[order.orderStatus].includes(orderStatus),
    409,
    "Invalid order transition",
  );
  const result = await tx.order.update({
    where: { id, orderStatus: order.orderStatus },
    data: { orderStatus },
    include: withItems,
    omit,
  });
  if (orderStatus === "CANCELLED")
    for (const item of order.items.sort((a, b) =>
      a.productId.localeCompare(b.productId),
    )) {
      const p = await tx.product.update({
        where: { id: item.productId },
        data: { stock: { increment: item.quantity } },
      });
      if (p.stock === item.quantity && p.isActive && !p.deletedAt)
        await alertSaved(tx, p.id, p.name, "PRODUCT_BACK_IN_STOCK");
    }
  await notify(tx, result);
  return result;
}
route(
  "patch",
  "/orders/:id/cancel",
  "Cancel pending or confirmed order",
  {},
  async ({ id, uid }) => atomic((tx) => transition(tx, id, "CANCELLED", uid)),
);
route(
  "patch",
  "/admin/orders/:id/status",
  "Advance order or cancel",
  { body: z.strictObject({ orderStatus: z.enum(Status) }) },
  async ({ id, tx, body }) => transition(tx, id, body.orderStatus),
);
const filters = page.extend({
  status: z.enum(Status).optional(),
  userId: uuid.optional(),
  search: text.optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
});
for (const admin of [true, false]) {
  const path = admin ? "/admin/orders" : "/orders";
  route(
    "get",
    path,
    "Order history",
    { query: filters },
    async ({ uid, q }) => {
      const where = {
        userId: admin ? q.userId : uid,
        orderStatus: q.status,
        orderNumber: { contains: q.search, mode: "insensitive" as const },
        createdAt: { gte: q.from, lte: q.to },
      };
      return list(
        await db.order.findMany({
          where,
          omit,
          include: withItems,
          orderBy: newest,
          ...windowOf(q.page),
        }),
        await db.order.count({ where }),
        q.page,
      );
    },
  );
  route(
    "get",
    path + "/:id",
    "Order with purchase snapshots",
    {},
    async ({ uid, id }) =>
      db.order.findFirstOrThrow({
        where: { id, userId: admin ? undefined : uid },
        include: withItems,
        omit,
      }),
  );
}
