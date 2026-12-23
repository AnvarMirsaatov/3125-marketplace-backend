import { PGlite } from "@electric-sql/pglite";
import { Duplex } from "node:stream";
import pg from "pg";
import fs from "node:fs";
// Feed PostgreSQL protocol frames directly to a fresh single-session engine.
// No socket or persistent database is required for this smoke test.
import "dotenv/config";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
const scratch = fs.mkdtempSync(join(tmpdir(), "ue-"));
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "postgresql://local@localhost:1/isolated_test";
process.env.UPLOAD_DIR = scratch;
process.env.ADMIN_PASSWORD = randomBytes(24).toString("hex");
process.env.TEST_PASSWORD = randomBytes(24).toString("hex");
const sql = await PGlite.create();
await sql.exec(
  fs.readFileSync("prisma/migrations/001_init/migration.sql", "utf8"),
);
class Wire extends Duplex {
  connect() {
    queueMicrotask(() => this.emit("connect"));
    return this;
  }
  setNoDelay() {}
  setKeepAlive() {}
  ref() {}
  unref() {}
  _read() {}
  _write(chunk, _, cb) {
    sql.execProtocolRaw(chunk).then((data) => {
      if (data.length) this.push(Buffer.from(data));
      cb();
    }, cb);
  }
}
const Base = pg.Pool;
pg.Pool = class extends Base {
  constructor(o) {
    super({ ...o, max: 1, stream: () => new Wire() });
  }
};
export const { db } = await import("../src/db.ts");
console.log("Database ready", await db.product.count());
const { seed } = await import("../prisma/seed.ts");
await seed();
await seed();
const { app } = await import("../src/app.ts");
const { createServer } = await import("node:http");
const server = createServer(app);
async function request(method, path, data, headers = {}) {
  const body = data ? JSON.stringify(data) : "";
  const options = {
    Host: "localhost",
    Connection: "close",
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(body),
    ...headers,
  };
  const raw =
    method +
    " " +
    path +
    " HTTP/1.1\r\n" +
    Object.entries(options)
      .map(([k, v]) => k + ": " + v)
      .join("\r\n") +
    "\r\n\r\n" +
    body;
  return new Promise((resolve, reject) => {
    let result = "";
    const stream = new Duplex({
      read() {},
      write(chunk, _, cb) {
        result += chunk.toString();
        cb();
      },
    });
    stream.remoteAddress = "127.0.0.1";
    stream.setTimeout = stream.setNoDelay = () => stream;
    stream.on("error", reject);
    stream.on("finish", () => {
      try {
        const [head, ...rest] = result.split("\r\n\r\n");
        const text = rest.join("\r\n\r\n");
        const status = Number(head.split(" ")[1]);
        const cookie = head.match(/set-cookie: ([^;]+)/i)?.[1];
        resolve({
          status,
          cookie,
          body: head.includes("application/json") ? JSON.parse(text) : text,
        });
      } catch (e) {
        reject(e);
      }
    });
    server.emit("connection", stream);
    stream.push(Buffer.from(raw));
  });
}
try {
  const { exercise } = await import("../tests/scenarios.mjs");
  await exercise(request);
} finally {
  await db.$disconnect();
  await sql.close();
  fs.rmSync(scratch, { recursive: true, force: true });
}
