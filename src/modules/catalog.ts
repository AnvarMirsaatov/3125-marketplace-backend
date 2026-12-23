import { z } from "zod";
import {
  route,
  check,
  flag,
  text,
  page,
  list,
  windowOf,
  newest,
} from "../core.js";
import { db, atomic, type Tx } from "../db.js";
import type { Prisma } from "../generated/client.js";
export const visible = {
  isActive: true,
  deletedAt: null,
  brand: { isActive: true },
  category: { isActive: true },
};
export const include = (uid: string) => ({
  brand: true,
  category: true,
  images: {
    orderBy: [
      { isMain: "desc" as const },
      { position: "asc" as const },
      { id: "asc" as const },
    ],
  },
  likes: { where: { userId: uid }, select: { id: true } },
  bookmarks: { where: { userId: uid }, select: { id: true } },
  cartItems: { where: { cart: { userId: uid } }, select: { quantity: true } },
});
type Full = Prisma.ProductGetPayload<{ include: ReturnType<typeof include> }>;
export function present({ likes, bookmarks, cartItems, ...p }: Full) {
  const cartQuantity = cartItems[0]?.quantity ?? 0;
  return {
    ...p,
    mainImage: p.images[0]?.url ?? null,
    isLiked: !!likes.length,
    isBookmarked: !!bookmarks.length,
    isInCart: cartQuantity > 0,
    cartQuantity,
    available:
      p.stock > 0 &&
      p.isActive &&
      !p.deletedAt &&
      p.brand.isActive &&
      p.category.isActive,
  };
}
const price = z
  .string()
  .regex(/^\d{1,10}(\.\d{1,2})?$/)
  .optional();
const sorts = {
  newest: { createdAt: "desc" },
  oldest: { createdAt: "asc" },
  price_asc: { price: "asc" },
  price_desc: { price: "desc" },
  rating_desc: { rating: "desc" },
  popular: { likesCount: "desc" },
} as const;
const query = page
  .extend({
    category: text.optional(),
    brand: text.optional(),
    search: text.optional(),
    name: text.optional(),
    minPrice: price,
    maxPrice: price,
    minRating: z
      .string()
      .regex(/^([0-4](\.\d{1,2})?|5(\.0+)?)$/)
      .optional(),
    inStock: flag,
    discount: flag,
    sort: z
      .enum(Object.keys(sorts) as (keyof typeof sorts)[])
      .default("newest"),
  })
  .refine(
    (q) =>
      !q.maxPrice || !q.minPrice || Number(q.maxPrice) >= Number(q.minPrice),
    "Invalid price range",
  );
const contains = (s: string) => ({ contains: s, mode: "insensitive" as const });
for (const path of [
  "/products",
  "/categories/:slug/products",
  "/admin/products",
  "/likes",
  "/bookmarks",
]) {
  const admin = path.startsWith("/admin");
  route(
    "get",
    path,
    "Browse " + path + " (10 per page)",
    {
      query,
      access: path === "/likes" || path === "/bookmarks" ? "user" : "guest",
    },
    async ({ q, req, uid }) => {
      const slug = req.params.slug ? String(req.params.slug) : q.category;
      if (req.params.slug)
        await db.category.findFirstOrThrow({ where: { slug, isActive: true } });
      const where: Prisma.ProductWhereInput = {
        deletedAt: null,
        isActive: admin ? undefined : true,
        category: { slug, isActive: admin ? undefined : true },
        brand: { slug: q.brand, isActive: admin ? undefined : true },
        name: q.name ? contains(q.name) : undefined,
        price: { gte: q.minPrice, lte: q.maxPrice },
        rating: { gte: q.minRating },
        stock:
          q.inStock === undefined
            ? undefined
            : q.inStock === "true"
              ? { gt: 0 }
              : 0,
        discount:
          q.discount === undefined
            ? undefined
            : q.discount === "true"
              ? { gt: 0 }
              : 0,
        likes: path === "/likes" ? { some: { userId: uid } } : undefined,
        bookmarks:
          path === "/bookmarks" ? { some: { userId: uid } } : undefined,
        OR: q.search
          ? [
              { name: contains(q.search) },
              { description: contains(q.search) },
              { brand: { name: contains(q.search) } },
            ]
          : undefined,
      };
      const [rows, n] = await db.$transaction([
        db.product.findMany({
          where,
          include: include(uid),
          orderBy: [sorts[q.sort], { id: "asc" }],
          ...windowOf(q.page),
        }),
        db.product.count({ where }),
      ]);
      return list(rows.map(present), n, q.page);
    },
  );
}
export const guest = { access: "guest" } as const;
export const product = (tx: Tx, id: string) =>
  tx.product.findFirstOrThrow({ where: { id, ...visible } });
async function related(p: { id: string; categoryId: string }, uid: string) {
  return (
    await db.product.findMany({
      where: { ...visible, id: { not: p.id }, categoryId: p.categoryId },
      include: include(uid),
      take: 10,
      orderBy: newest,
    })
  ).map(present);
}
route(
  "get",
  "/products/:id/related",
  "Other products in category",
  guest,
  async ({ id, uid }) => related(await product(db, id), uid),
);
route(
  "get",
  "/products/:slug",
  "Product gallery, specifications and recommendations",
  guest,
  async ({ req, uid }) => {
    const p = await db.product.findFirstOrThrow({
      where: { slug: String(req.params.slug), ...visible },
      include: include(uid),
    });
    return { ...present(p), relatedProducts: await related(p, uid) };
  },
);
const counts = { _count: { select: { products: { where: visible } } } };
route("get", "/categories", "Active categories", guest, async () =>
  (
    await db.category.findMany({
      where: { isActive: true },
      include: counts,
      orderBy: { name: "asc" },
    })
  ).map(({ _count, ...c }) => ({ ...c, productsCount: _count.products })),
);
route(
  "get",
  "/categories/:slug",
  "Category by slug",
  guest,
  async ({ req }) => {
    const { _count, ...c } = await db.category.findFirstOrThrow({
      where: { slug: String(req.params.slug), isActive: true },
      include: counts,
    });
    return { ...c, productsCount: _count.products };
  },
);
route("get", "/brands", "Active brands", guest, async () =>
  db.brand.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
);
for (const kind of ["likes", "bookmarks"])
  for (const method of ["put", "delete"] as const) {
    const add = method === "put";
    route(
      method,
      "/" + kind + "/:productId",
      method + " " + kind,
      {},
      async ({ uid, id }) =>
        atomic(async (tx) => {
          const where = { userId: uid, productId: id };
          if (add) await product(tx, id);
          if (kind === "bookmarks") {
            if (add)
              await tx.bookmark.createMany({
                data: [where],
                skipDuplicates: true,
              });
            else await tx.bookmark.deleteMany({ where });
            return { isBookmarked: add };
          }
          const { count } = add
            ? await tx.like.createMany({ data: [where], skipDuplicates: true })
            : await tx.like.deleteMany({ where });
          const p = count
            ? await tx.product.update({
                where: { id },
                data: { likesCount: { increment: add ? 1 : -1 } },
              })
            : await tx.product.findUniqueOrThrow({ where: { id } });
          return { isLiked: add, likesCount: p.likesCount };
        }),
    );
  }
const review = z.strictObject({
  rating: z.number().int().min(1).max(5),
  comment: text.max(2000),
});
async function recalc(tx: Tx, productId: string) {
  const result = await tx.review.aggregate({
    where: { productId },
    _count: true,
    _avg: { rating: true },
  });
  await tx.product.update({
    where: { id: productId },
    data: { reviewsCount: result._count, rating: result._avg.rating ?? 0 },
  });
}
route(
  "get",
  "/products/:id/reviews",
  "Verified buyer reviews",
  { ...guest, query: page },
  async ({ id, q }) => {
    await product(db, id);
    const where = { productId: id };
    return list(
      await db.review.findMany({
        where,
        include: { user: { select: { fullName: true, avatar: true } } },
        orderBy: newest,
        ...windowOf(q.page),
      }),
      await db.review.count({ where }),
      q.page,
    );
  },
);
route(
  "post",
  "/products/:id/reviews",
  "Review a delivered product",
  { body: review },
  async ({ uid, id, body }) =>
    atomic(async (tx) => {
      await product(tx, id);
      check(
        await tx.orderItem.findFirst({
          where: {
            productId: id,
            order: { userId: uid, orderStatus: "DELIVERED" },
          },
        }),
        403,
        "Delivered order required",
      );
      const row = await tx.review.create({
        data: { ...body, userId: uid, productId: id },
      });
      await recalc(tx, id);
      return row;
    }),
);
route(
  "patch",
  "/reviews/:id",
  "Edit own review",
  { body: review.partial() },
  async ({ uid, id, body }) =>
    atomic(async (tx) => {
      const row = await tx.review.update({
        where: { id, userId: uid },
        data: body,
      });
      await recalc(tx, row.productId);
      return row;
    }),
);
for (const admin of [false, true])
  route(
    "delete",
    (admin ? "/admin" : "") + "/reviews/:id",
    "Remove review",
    {},
    async ({ uid, id, tx }) => {
      const remove = async (t: Tx) => {
        const row = await t.review.delete({
          where: { id, userId: admin ? undefined : uid },
        });
        await recalc(t, row.productId);
        return row;
      };
      return admin ? remove(tx) : atomic(remove);
    },
  );
