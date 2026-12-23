import { responseData } from "./responses.js";
import { z } from "zod";
export const paths: Record<string, Record<string, unknown>> = {};
export function describeRoute(
  method: string,
  path: string,
  summary: string,
  access: string,
  query: z.ZodType,
  body: z.ZodType | undefined,
  upload: boolean,
  status: number,
) {
  const spec = z.toJSONSchema(query, { io: "input", unrepresentable: "any" });
  const parameters: unknown[] = Object.entries(spec.properties || {}).map(
    ([name, schema]) => ({ name, in: "query", schema }),
  );
  for (const [, name] of path.matchAll(/:(\w+)/g))
    parameters.push({
      name,
      in: "path",
      required: true,
      schema: { type: "string" },
    });
  if (access === "cookie")
    parameters.push({
      name: "X-CSRF",
      in: "header",
      required: true,
      schema: { type: "string", example: "1" },
    });
  if (path.endsWith("/checkout"))
    parameters.push({
      name: "Idempotency-Key",
      in: "header",
      required: true,
      schema: { type: "string", minLength: 8 },
    });
  const file = path.includes("avatar") ? "avatar" : "images";
  const schema = upload
    ? {
        type: "object",
        properties: {
          [file]:
            file === "images" && method === "post"
              ? { type: "array", items: { type: "string", format: "binary" } }
              : { type: "string", format: "binary" },
        },
      }
    : body && z.toJSONSchema(body, { io: "input", unrepresentable: "any" });
  const key = path.replace(/:(\w+)/g, "{$1}");
  const record = (paths[key] ??= {});
  record[method] = {
    summary,
    description: access + " • " + summary,
    tags: [path.split("/")[1]],
    security:
      access === "guest"
        ? []
        : access === "cookie"
          ? [{ refresh: [] }]
          : [{ bearer: [] }],
    parameters,
    requestBody: schema
      ? {
          required: true,
          content: {
            [upload ? "multipart/form-data" : "application/json"]: { schema },
          },
        }
      : undefined,
    responses: {
      [status]: {
        description: "Success",
        content: {
          "application/json": {
            schema: {
              allOf: [
                { $ref: "#/components/schemas/Success" },
                {
                  type: "object",
                  properties: { data: responseData(method, path) },
                },
              ],
            },
          },
        },
      },
      default: {
        description: "Error",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/Error" },
          },
        },
      },
    },
  };
}
export const spec = {
  openapi: "3.1.0",
  info: {
    title: "USEEFFECT API",
    version: "1.0.0",
    description:
      "Login, then enter data.accessToken in Authorize. Use X-CSRF: 1 with refresh cookie. Prices are decimal strings in USD. Pages contain up to ten records.",
  },
  servers: [{ url: "/api/v1" }],
  paths,
  components: {
    securitySchemes: {
      bearer: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      refresh: { type: "apiKey", in: "cookie", name: "refresh" },
    },
    schemas: {
      Success: {
        type: "object",
        required: ["success", "message", "data"],
        properties: {
          success: { const: true },
          message: { type: "string" },
          data: {},
          pagination: {
            type: "object",
            properties: {
              currentPage: { type: "integer" },
              pageSize: { const: 10 },
              totalPages: { type: "integer" },
              totalItems: { type: "integer" },
              hasNextPage: { type: "boolean" },
              hasPreviousPage: { type: "boolean" },
            },
          },
        },
      },
      Error: {
        type: "object",
        properties: {
          success: { const: false },
          code: { type: "string" },
          message: { type: "string" },
          errors: { type: "array", items: { type: "object" } },
        },
        example: {
          success: false,
          code: "VALIDATION_ERROR",
          message: "Validation failed",
          errors: [{ field: "email", message: "Invalid email" }],
        },
      },
    },
  },
};
