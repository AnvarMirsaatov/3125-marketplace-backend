import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
const secret = () => randomBytes(32).toString("hex");
const db = secret();
writeFileSync(
  ".env",
  readFileSync(".env.example", "utf8")
    .replaceAll("__DB__", db)
    .replace(
      /^(POSTGRES_PASSWORD|JWT_ACCESS_SECRET|JWT_REFRESH_SECRET|ADMIN_PASSWORD|TEST_PASSWORD)=$/gm,
      (_, k) => k + "=" + (k === "POSTGRES_PASSWORD" ? db : secret()),
    ),
  { flag: "wx", mode: 0o600 },
);
