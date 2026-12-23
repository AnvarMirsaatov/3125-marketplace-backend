type Shape = Record<string, unknown>;
const str = { type: "string" },
  int = { type: "integer" },
  bool = { type: "boolean" },
  amount = { type: "string", example: "24.99" },
  nullable = { type: ["string", "null"] };
const obj = (properties: Shape) => ({ type: "object", properties });
const arr = (items: Shape) => ({ type: "array", items });
const base = {
  id: { type: "string", format: "uuid" },
  createdAt: { type: "string", format: "date-time" },
  updatedAt: { type: "string", format: "date-time" },
};
const image = obj({
  ...base,
  productId: str,
  url: str,
  position: int,
  isMain: bool,
});
const category = obj({
  ...base,
  name: str,
  slug: str,
  image: nullable,
  isActive: bool,
  description: str,
  productsCount: int,
});
const user = obj({
  ...base,
  fullName: str,
  email: str,
  phone: nullable,
  avatar: nullable,
  role: { enum: ["USER", "ADMIN"] },
  isBlocked: bool,
});
const product = obj({
  ...base,
  name: str,
  slug: str,
  categoryId: str,
  brandId: str,
  price: amount,
  oldPrice: nullable,
  stock: int,
  currency: str,
  description: str,
  shortDescription: str,
  discount: int,
  specifications: { type: "object" },
  isActive: bool,
  deletedAt: nullable,
  rating: str,
  likesCount: int,
  reviewsCount: int,
});
const card = obj({
  ...product.properties,
  images: arr(image),
  mainImage: nullable,
  category,
  brand: category,
  isLiked: bool,
  isBookmarked: bool,
  isInCart: bool,
  cartQuantity: int,
  available: bool,
});
const totals = {
  subtotal: amount,
  discount: amount,
  totalPrice: amount,
  deliveryPrice: amount,
  currency: str,
};
const order = obj({
  ...base,
  ...totals,
  userId: str,
  orderNumber: str,
  customerName: str,
  deliveryAddress: str,
  phone: str,
  paymentMethod: str,
  paymentStatus: str,
  orderStatus: str,
  items: arr(
    obj({
      ...base,
      productName: str,
      productId: str,
      productImage: nullable,
      price: amount,
      quantity: int,
      totalPrice: amount,
    }),
  ),
});
const review = obj({
  ...base,
  productId: str,
  userId: str,
  rating: int,
  comment: str,
  user: obj({ fullName: str, avatar: nullable }),
});
const notification = obj({
  ...base,
  userId: str,
  title: str,
  message: str,
  type: str,
  relatedProductId: nullable,
  relatedOrderId: nullable,
  isRead: bool,
  readAt: nullable,
});
const address = obj({ ...base, userId: str, address: str, isDefault: bool });
const counters = obj({
  likesCount: int,
  bookmarksCount: int,
  cartItemsCount: int,
  unreadNotificationsCount: int,
});
const cart = obj({
  ...totals,
  cartItemsCount: int,
  items: arr(
    obj({
      id: str,
      productId: str,
      product: { anyOf: [card, { type: "null" }] },
      available: bool,
      totalPrice: amount,
      quantity: int,
    }),
  ),
});
const count = obj({ count: int });
const dashboard = obj({
  totalUsers: int,
  activeUsers: int,
  totalProducts: int,
  activeProducts: int,
  inactiveProducts: int,
  totalCategories: int,
  totalOrders: int,
  pendingOrders: int,
  confirmedOrders: int,
  processingOrders: int,
  deliveredOrders: int,
  shippedOrders: int,
  cancelledOrders: int,
  confirmedRevenue: amount,
  recentOrders: arr(order),
  mostSoldProducts: arr(obj({ id: str, name: str, sold: int })),
  mostLikedProducts: arr(product),
  lowStockProducts: arr(product),
  outOfStockProducts: arr(product),
});
export function responseData(method: string, path: string): Shape {
  const p = path.replace(/^\/admin/, "");
  const get = method === "get";
  if (p === "/dashboard/chart")
    return arr(obj({ date: str, orders: int, revenue: amount }));
  if (p === "/dashboard") return dashboard;
  if (p.endsWith("/counters")) return counters;
  if (p === "/auth/login" || p === "/auth/refresh")
    return obj({ accessToken: str });
  if (p === "/auth/forgot-password") return obj({ message: str });
  if (
    ["/auth/logout", "/auth/reset-password", "/auth/change-password"].includes(
      p,
    )
  )
    return { type: "null" };
  if (p.startsWith("/auth") || p.startsWith("/users"))
    return get && p === "/users" ? arr(user) : user;
  if (p.startsWith("/addresses")) return get ? arr(address) : address;
  if (p.startsWith("/notifications"))
    return p.endsWith("count") || p.endsWith("all")
      ? count
      : get
        ? arr(notification)
        : notification;
  if (p.startsWith("/orders"))
    return get && p === "/orders" ? arr(order) : order;
  if (p.startsWith("/cart"))
    return method !== "delete"
      ? cart
      : p === "/cart"
        ? count
        : obj({ ...base, cartId: str, productId: str, quantity: int });
  if (p.includes("/reviews")) return get ? arr(review) : review;
  if (p.includes("/images")) return p.endsWith("/images") ? arr(image) : image;
  if (get && /\/(products|likes|bookmarks|related)$/.test(p)) return arr(card);
  if (p.startsWith("/likes")) return obj({ isLiked: bool, likesCount: int });
  if (p.startsWith("/bookmarks")) return obj({ isBookmarked: bool });
  if (p.startsWith("/products"))
    return get
      ? p.endsWith(":slug")
        ? obj({ ...card.properties, relatedProducts: arr(card) })
        : card
      : product;
  return get && ["/categories", "/brands"].includes(p)
    ? arr(category)
    : category;
}
