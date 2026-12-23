import { z } from "zod";
import {
  route,
  safe,
  text,
  phone,
  page,
  flag,
  windowOf,
  list,
  newest,
} from "../core.js";
import { db, atomic } from "../db.js";
import { visible } from "./catalog.js";
route("get", "/users/me", "My profile", {}, async ({ uid }) =>
  db.user.findUniqueOrThrow({ where: { id: uid }, select: safe }),
);
route(
  "patch",
  "/users/me",
  "Edit profile",
  {
    body: z.strictObject({
      fullName: text.optional(),
      phone: phone.nullable().optional(),
    }),
  },
  async ({ uid, body }) =>
    db.user.update({ where: { id: uid }, data: body, select: safe }),
);
route(
  "get",
  "/users/me/counters",
  "Header counters",
  {},
  async ({ uid: userId }) => {
    const [likesCount, bookmarksCount, cart, unreadNotificationsCount] =
      await db.$transaction([
        db.like.count({ where: { userId, product: visible } }),
        db.bookmark.count({ where: { userId, product: visible } }),
        db.cartItem.aggregate({
          where: { cart: { userId } },
          _sum: { quantity: true },
        }),
        db.notification.count({ where: { userId, isRead: false } }),
      ]);
    return {
      likesCount,
      bookmarksCount,
      cartItemsCount: cart._sum.quantity ?? 0,
      unreadNotificationsCount,
    };
  },
);
const address = z.strictObject({
  address: text,
  isDefault: z.boolean().optional(),
});
route("get", "/addresses", "My delivery addresses", {}, async ({ uid }) =>
  db.address.findMany({
    where: { userId: uid },
    orderBy: [{ isDefault: "desc" }, ...newest],
  }),
);
for (const method of ["post", "patch"] as const)
  route(
    method,
    method === "post" ? "/addresses" : "/addresses/:id",
    "Save address and optionally make default",
    { body: method === "post" ? address : address.partial() },
    async ({ uid: userId, id, body }) =>
      atomic(async (tx) => {
        if (body.isDefault)
          await tx.address.updateMany({
            where: { userId, isDefault: true },
            data: { isDefault: false },
          });
        return id
          ? tx.address.update({ where: { id, userId }, data: body })
          : tx.address.create({
              data: { ...body, address: body.address!, userId },
            });
      }),
  );
route(
  "delete",
  "/addresses/:id",
  "Delete own address",
  {},
  async ({ id, uid }) => db.address.delete({ where: { id, userId: uid } }),
);
route(
  "get",
  "/notifications",
  "Inbox",
  { query: page.extend({ unread: flag }) },
  async ({ uid, q }) => {
    const where = {
      userId: uid,
      isRead: q.unread === "true" ? false : undefined,
    };
    return list(
      await db.notification.findMany({
        where,
        ...windowOf(q.page),
        orderBy: newest,
      }),
      await db.notification.count({ where }),
      q.page,
    );
  },
);
route(
  "get",
  "/notifications/unread-count",
  "Unread count",
  {},
  async ({ uid }) => ({
    count: await db.notification.count({
      where: { userId: uid, isRead: false },
    }),
  }),
);
route(
  "patch",
  "/notifications/read-all",
  "Mark all read",
  {},
  async ({ uid }) =>
    db.notification.updateMany({
      where: { userId: uid, isRead: false },
      data: { isRead: true, readAt: new Date() },
    }),
);
route(
  "patch",
  "/notifications/:id/read",
  "Mark one read",
  {},
  async ({ uid, id }) => {
    await db.notification.updateMany({
      where: { id, userId: uid, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return db.notification.findUniqueOrThrow({ where: { id, userId: uid } });
  },
);
route(
  "delete",
  "/notifications/:id",
  "Delete own notification",
  {},
  async ({ uid, id }) => db.notification.delete({ where: { id, userId: uid } }),
);
