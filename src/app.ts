import express, { type ErrorRequestHandler } from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { ZodError } from "zod";
import { MulterError } from "multer";
import { env, origins } from "./config.js";
import { router, Failure } from "./core.js";
import { spec } from "./docs.js";
import "./modules/auth.js";
import "./modules/catalog.js";
import "./modules/account.js";
import "./modules/orders.js";
import "./modules/admin.js";
import "./modules/uploads.js";
export const app = express();
app.disable("x-powered-by");
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    strictTransportSecurity: env.NODE_ENV === "production",
    contentSecurityPolicy: {
      directives: {
        upgradeInsecureRequests: env.NODE_ENV === "production" ? [] : null,
      },
    },
  }),
);
app.use(cors({ origin: origins, credentials: true }));
app.get("/", (_req, res) => res.redirect(302, "/api/docs"));
app.use(
  "/uploads",
  express.static(env.UPLOAD_DIR, {
    index: false,
    immutable: true,
    maxAge: "1d",
  }),
);
app.get("/api/docs/openapi.json", (_req, res) => res.json(spec));
app.get("/api/docs/init.js", (_req, res) =>
  res
    .type("js")
    .send(
      "SwaggerUIBundle({url:'/api/docs/openapi.json',dom_id:'#swagger-ui',withCredentials:true})",
    ),
);
app.get("/api/docs", (_req, res) =>
  res
    .type("html")
    .send(
      '<!doctype html><title>USEEFFECT API</title><link rel="stylesheet" href="/api/docs/assets/swagger-ui.css"><main id="swagger-ui"></main><script src="/api/docs/assets/swagger-ui-bundle.js"></script><script src="/api/docs/init.js"></script>',
    ),
);
app.use(
  "/api/docs/assets",
  express.static("node_modules/swagger-ui-dist", { index: false }),
);
app.use(
  "/api/v1",
  (_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  },
  rateLimit({
    limit: 300,
    windowMs: 60000,
    handler: () => {
      throw new Failure(429, "Too many requests");
    },
  }),
  express.json({ limit: "128kb" }),
  router,
);
app.use(() => {
  throw new Failure(404, "Not found");
});
const errors: ErrorRequestHandler = (e, req, res, next) => {
  if (res.headersSent) return next(e);
  if (e instanceof ZodError) {
    res
      .status(422)
      .json({
        success: false,
        message: "Validation failed",
        code: "VALIDATION_ERROR",
        errors: e.issues.map((i) => ({
          field: i.path.join("."),
          message: i.message,
        })),
      });
    return;
  }
  const status =
    e instanceof Failure
      ? e.status
      : e instanceof MulterError
        ? 422
        : e.code === "P2025"
          ? 404
          : ["P2002", "P2003", "P2034"].includes(e.code)
            ? 409
            : e.status === 413
              ? 413
              : e.status === 400
                ? 400
                : 500;
  const codes: Record<number, string> = {
    400: "BAD_REQUEST",
    401: "UNAUTHORIZED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    409: "CONFLICT",
    413: "TOO_LARGE",
    422: "VALIDATION_ERROR",
    429: "RATE_LIMIT",
    500: "INTERNAL_ERROR",
  };
  if (status === 500)
    console.error(req.method, req.route?.path, e.name, e.code);
  res
    .status(status)
    .json({
      success: false,
      code: codes[status],
      message: e instanceof Failure ? e.message : codes[status],
    });
};
app.use(errors);
