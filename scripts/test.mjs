import "dotenv/config";
import { execFileSync } from "node:child_process";
const url = new URL(process.env.TEST_DATABASE_URL);
if (
  !/^postgres(ql)?:$/.test(url.protocol) ||
  !/^\/\w+_test$/.test(url.pathname) ||
  url.pathname === new URL(process.env.DATABASE_URL).pathname ||
  url.search
)
  throw Error("Use a separate database ending in _test without URL parameters");
const env = {
  ...process.env,
  NODE_ENV: "test",
  DATABASE_URL: url.href,
  UPLOAD_DIR: "uploads-test",
};
const run = (bin, ...args) =>
  execFileSync(bin, args, { env, stdio: "inherit" });
run("prisma", "generate");
run("prisma", "migrate", "deploy");
run("node", "--import", "tsx", "prisma/seed.ts");
run("vitest", "run");
