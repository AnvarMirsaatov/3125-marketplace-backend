import { randomBytes, createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import jwt from "jsonwebtoken";
import { parseCookie } from "cookie";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { Response } from "express";
import { route, check, safe, text, Failure } from "../core.js";
import { db, atomic, type Tx } from "../db.js";
import { env } from "../config.js";
const email = z.email().max(254).toLowerCase();
const password = z
  .string()
  .min(8)
  .refine(
    (v) => v.trim().length >= 8 && Buffer.byteLength(v) <= 72,
    "Use 8 or more characters and at most 72 bytes",
  );
const pair = { password, confirmPassword: password };
const match = (o: { password: string; confirmPassword: string }) =>
  o.password === o.confirmPassword;
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const cookie = {
  path: "/api/v1/auth",
  httpOnly: true,
  sameSite: "strict" as const,
  secure: env.NODE_ENV === "production",
  domain: env.COOKIE_DOMAIN || undefined,
};
async function issue(tx: Tx, uid: string, version: number) {
  const id = randomUUID();
  const refresh = jwt.sign(
    { sub: uid, jti: id, v: version },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN },
  );
  await tx.refreshToken.create({
    data: {
      id,
      userId: uid,
      digest: digest(refresh),
      expiresAt: new Date(Date.now() + env.JWT_REFRESH_EXPIRES_IN * 1000),
    },
  });
  const accessToken = jwt.sign(
    { sub: uid, v: version },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN },
  );
  return { accessToken, refresh };
}
function send(res: Response, pair: { accessToken: string; refresh: string }) {
  res.cookie("refresh", pair.refresh, {
    ...cookie,
    maxAge: env.JWT_REFRESH_EXPIRES_IN * 1000,
  });
  return { accessToken: pair.accessToken };
}
route(
  "post",
  "/auth/register",
  "Create a customer account",
  {
    access: "guest",
    limit: true,
    body: z
      .strictObject({ email, fullName: text, ...pair })
      .refine(match, "Passwords must match"),
  },
  async ({ body }) =>
    db.user.create({
      data: {
        email: body.email,
        fullName: body.fullName,
        passwordHash: await bcrypt.hash(body.password, 12),
      },
      select: safe,
    }),
);
route(
  "post",
  "/auth/login",
  "Sign in and set refresh cookie",
  { access: "guest", limit: true, body: z.strictObject({ email, password }) },
  async ({ body, res }) => {
    const user = await db.user.findUnique({ where: { email: body.email } });
    const valid = await bcrypt.compare(
      body.password,
      user?.passwordHash ?? (await bcrypt.hash(randomUUID(), 12)),
    );
    check(user && valid && !user.isBlocked, 401, "Invalid credentials");
    return send(res, await issue(db, user.id, user.version));
  },
);
route(
  "post",
  "/auth/refresh",
  "Rotate a refresh session",
  { access: "cookie" },
  async ({ req, res }) => {
    const token = parseCookie(req.headers.cookie || "").refresh || "";
    let payload;
    try {
      payload = jwt.verify(token, env.JWT_REFRESH_SECRET, {
        algorithms: ["HS256"],
      });
    } catch {
      throw new Failure(401, "Invalid session");
    }
    check(
      typeof payload === "object" && payload.sub && payload.jti,
      401,
      "Invalid session",
    );
    const { sub, jti, v } = payload;
    return send(
      res,
      await atomic(async (tx) => {
        const removed = await tx.refreshToken.deleteMany({
          where: {
            id: jti,
            userId: sub,
            digest: digest(token),
            expiresAt: { gt: new Date() },
            user: { version: v, isBlocked: false },
          },
        });
        check(removed.count, 401, "Session expired");
        return issue(tx, sub, v);
      }),
    );
  },
);
route(
  "post",
  "/auth/logout",
  "Revoke current refresh cookie",
  { access: "cookie" },
  async ({ req, res }) => {
    await db.refreshToken.deleteMany({
      where: {
        digest: digest(parseCookie(req.headers.cookie || "").refresh || ""),
      },
    });
    res.clearCookie("refresh", cookie);
  },
);
route("get", "/auth/me", "Show current account", {}, async ({ uid }) =>
  db.user.findUniqueOrThrow({ where: { id: uid }, select: safe }),
);
async function notify(email: string, token: string) {
  const link = env.FRONTEND_URL + "/reset-password#token=" + token;
  if (env.NODE_ENV !== "production") {
    const dir = env.NODE_ENV === "test" ? ".mail/test" : ".mail";
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await writeFile(dir + "/" + digest(email) + ".txt", link, { mode: 0o600 });
    return;
  }
  const smtp = createRequire(import.meta.url)("nodemailer").createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    requireTLS: true,
    auth: env.SMTP_USER
      ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD }
      : undefined,
  });
  await smtp.sendMail({
    from: env.SMTP_FROM,
    to: email,
    subject: "USEEFFECT password reset",
    text: link,
  });
}
route(
  "post",
  "/auth/forgot-password",
  "Send single use reset link",
  { access: "guest", limit: true, body: z.strictObject({ email }) },
  async ({ body }) => {
    const user = await db.user.findUnique({ where: { email: body.email } });
    if (user && !user.isBlocked) {
      const token = randomBytes(32).toString("hex");
      await atomic(async (tx) => {
        await tx.passwordResetToken.deleteMany({ where: { userId: user.id } });
        await tx.passwordResetToken.create({
          data: {
            userId: user.id,
            digest: digest(token),
            expiresAt: new Date(Date.now() + 900000),
          },
        });
      });
      void notify(user.email, token).catch(() =>
        console.error("Reset mail delivery failed"),
      );
    }
    return { message: "If eligible, a link will be sent." };
  },
);
async function replace(
  tx: Tx,
  id: string,
  passwordHash: string,
  version: number,
) {
  await tx.user.update({
    where: { id, version },
    data: { passwordHash, version: { increment: 1 } },
  });
  await tx.refreshToken.deleteMany({ where: { userId: id } });
  await tx.passwordResetToken.deleteMany({ where: { userId: id } });
}
route(
  "post",
  "/auth/reset-password",
  "Consume reset link and revoke sessions",
  {
    access: "guest",
    limit: true,
    body: z
      .strictObject({ token: z.string().length(64), ...pair })
      .refine(match, "Passwords must match"),
  },
  async ({ body }) => {
    const hash = await bcrypt.hash(body.password, 12);
    await atomic(async (tx) => {
      const reset = await tx.passwordResetToken.findUnique({
        where: { digest: digest(body.token) },
        include: { user: { select: { version: true, isBlocked: true } } },
      });
      check(
        reset && !reset.user.isBlocked && reset.expiresAt > new Date(),
        400,
        "Invalid reset link",
      );
      await replace(tx, reset.userId, hash, reset.user.version);
    });
  },
);
route(
  "patch",
  "/auth/change-password",
  "Change password and sign out everywhere",
  {
    limit: true,
    body: z
      .strictObject({ currentPassword: password, ...pair })
      .refine(match, "Passwords must match"),
  },
  async ({ body, uid }) => {
    const user = await db.user.findUniqueOrThrow({ where: { id: uid } });
    check(
      await bcrypt.compare(body.currentPassword, user.passwordHash),
      401,
      "Invalid credentials",
    );
    const hash = await bcrypt.hash(body.password, 12);
    await atomic((tx) => replace(tx, uid, hash, user.version));
  },
);
