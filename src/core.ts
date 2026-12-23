import { z } from "zod";
import {
  Router,
  type Request,
  type Response,
  type RequestHandler,
} from "express";
import { db, atomic, type Tx } from "./db.js";
import { env, origins } from "./config.js";
import jwt from "jsonwebtoken";
import { rateLimit } from "express-rate-limit";
import { describeRoute } from "./docs.js";
export const router = Router();
export class Failure extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function check(
  value: unknown,
  status = 404,
  msg = "Not found",
): asserts value {
  if (!value) throw new Failure(status, msg);
}
export const text = z.string().trim().min(1).max(200);
export const phone = z.string().regex(/^\+?[0-9]{7,15}$/);
export const uuid = z.uuid();
export const page = z.strictObject({
  page: z
    .string()
    .regex(/^[1-9]\d{0,6}$/)
    .optional(),
});
export const flag = z.enum(["true", "false"]).optional();
export const safe = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  phone: true,
  avatar: true,
  createdAt: true,
  updatedAt: true,
  isBlocked: true,
} as const;
export const newest = [{ createdAt: "desc" as const }, { id: "desc" as const }];
export function windowOf(p?: string) {
  return { skip: (Number(p || 1) - 1) * 10, take: 10 };
}
export function list(data: unknown[], totalItems: number, p?: string) {
  const currentPage = Number(p || 1),
    totalPages = Math.ceil(totalItems / 10);
  return {
    data,
    pagination: {
      currentPage,
      pageSize: 10,
      totalItems,
      totalPages,
      hasNextPage: currentPage < totalPages,
      hasPreviousPage: currentPage > 1,
    },
  };
}
const loginLimit = rateLimit({
  windowMs: 900000,
  limit: 15,
  skipSuccessfulRequests: true,
  handler: () => {
    throw new Failure(429, "Too many attempts");
  },
});
type Context = { req: Request; res: Response; uid: string; id: string; tx: Tx };
type Options<B extends z.ZodType, Q extends z.ZodType> = {
  body?: B;
  query?: Q;
  access?: "guest" | "admin" | "cookie" | "user";
  upload?: RequestHandler;
  limit?: boolean;
};
export function route<
  B extends z.ZodType = z.ZodUndefined,
  Q extends z.ZodType = typeof page,
>(
  method: "get" | "post" | "patch" | "put" | "delete",
  path: string,
  summary: string,
  opts: Options<B, Q>,
  fn: (
    ctx: Context & { body: z.output<B>; q: z.output<Q> },
  ) => Promise<unknown>,
) {
  const access = path.startsWith("/admin/") ? "admin" : opts.access || "user";
  const query = opts.query || z.strictObject({});
  const status =
    (method === "post" && !path.includes("/auth/")) ||
    path.endsWith("/register")
      ? 201
      : 200;
  describeRoute(
    method,
    path,
    summary,
    access,
    query,
    opts.body,
    !!opts.upload,
    status,
  );
  const auth: RequestHandler = async (req, res, next) => {
    let uid = "";
    if (access === "cookie")
      check(
        origins.includes(req.get("origin") || "") && req.get("X-CSRF") === "1",
        403,
        "Origin or CSRF header invalid",
      );
    else if (
      access !== "guest" ||
      (req.headers.authorization && !path.startsWith("/auth/"))
    ) {
      let payload;
      try {
        payload = jwt.verify(
          req.get("authorization")?.match(/^Bearer (\S+)$/)?.[1] || "",
          env.JWT_ACCESS_SECRET,
          { algorithms: ["HS256"] },
        );
      } catch {
        throw new Failure(401, "Unauthorized");
      }
      check(typeof payload === "object" && payload.sub, 401, "Unauthorized");
      const user = await db.user.findUnique({
        where: { id: payload.sub },
        select: { version: true, isBlocked: true, role: true },
      });
      check(
        user && !user.isBlocked && user.version === payload.v,
        401,
        "Unauthorized",
      );
      check(access !== "admin" || user.role === "ADMIN", 403, "Admin only");
      uid = payload.sub;
    }
    res.locals.uid = uid;
    next();
  };
  router[method](
    path,
    ...(opts.limit ? [loginLimit] : []),
    auth,
    ...(opts.upload ? [opts.upload] : []),
    async (req, res) => {
      const uid = res.locals.uid as string,
        id = String(req.params.id || req.params.productId || "");
      if (id) uuid.parse(id);
      const body = opts.body?.parse(req.body) as z.output<B>,
        q = query.parse(req.query) as z.output<Q>;
      const run = (tx: Tx) => fn({ tx, req, res, id, uid, body, q });
      const value =
        access === "admin" && method !== "get"
          ? await atomic(async (tx) => {
              check(
                await tx.user.findFirst({
                  where: { id: uid, isBlocked: false, role: "ADMIN" },
                }),
                403,
                "Admin only",
              );
              const data = await run(tx);
              await tx.adminAuditLog.create({
                data: {
                  adminId: uid,
                  action: method + " " + path,
                  entityType: path.split("/")[2],
                  entityId: id || String((data as { id?: string })?.id || ""),
                },
              });
              return data;
            })
          : await run(db);
      const result =
        value && typeof value === "object" && "pagination" in value
          ? value
          : { data: value ?? null };
      res
        .status(status)
        .json({
          success: true,
          message: "Operation completed successfully",
          ...result,
          ...(/^\/(likes|bookmarks)\//.test(path) ? (value as object) : {}),
        });
    },
  );
}
