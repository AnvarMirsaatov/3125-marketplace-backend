import "dotenv/config";
import { z } from "zod";
const lifetime = z
  .string()
  .regex(/^\d{1,6}[smhd]$/)
  .transform(
    (s) =>
      Number(s.slice(0, -1)) * { s: 1, m: 60, h: 3600, d: 86400 }[s.slice(-1)]!,
  )
  .pipe(z.number().positive());
const schema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_REFRESH_SECRET: z.string().min(32),
    JWT_ACCESS_EXPIRES_IN: lifetime.prefault("15m"),
    JWT_REFRESH_EXPIRES_IN: lifetime.prefault("7d"),
    FRONTEND_URL: z.url({ protocol: /^https?$/ }),
    CORS_ORIGINS: z
      .string()
      .transform((s) => s.split(",").map((v) => v.trim()))
      .pipe(z.array(z.url({ protocol: /^https?$/ }))),
    COOKIE_DOMAIN: z.string().optional(),
    UPLOAD_DIR: z.string().min(1),
    PUBLIC_BASE_URL: z.url({ protocol: /^https?$/ }),
    MAX_FILE_SIZE: z.coerce.number().int().positive().max(10000000),
    DEFAULT_CURRENCY: z.literal("USD"),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    SMTP_FROM: z.string().optional(),
  })
  .refine(
    (v) => v.JWT_ACCESS_SECRET !== v.JWT_REFRESH_SECRET,
    "Use distinct JWT secrets",
  )
  .refine(
    (v) =>
      v.NODE_ENV !== "production" ||
      (v.SMTP_HOST &&
        v.SMTP_FROM &&
        [v.FRONTEND_URL, v.PUBLIC_BASE_URL, ...v.CORS_ORIGINS].every((x) =>
          x.startsWith("https://"),
        )),
    "Production requires HTTPS and SMTP",
  );
const result = schema.safeParse(process.env);
if (!result.success)
  throw Error(
    result.error.issues
      .map((i) => i.path.join(".") + " " + i.message)
      .join("\n"),
  );
export const env = result.data;
export const origins = [
  ...env.CORS_ORIGINS,
  env.FRONTEND_URL,
  env.PUBLIC_BASE_URL,
].map((x) => new URL(x).origin);
