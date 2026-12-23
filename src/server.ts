import { app } from "./app.js";
import { db } from "./db.js";
import { env } from "./config.js";
async function start() {
  await db.$queryRaw`SELECT 1`;
  const server = app.listen(env.PORT, () =>
    console.log("USEEFFECT listening on", env.PORT),
  );
  server.on("error", async () => {
    console.error("Cannot bind HTTP port", env.PORT);
    await db.$disconnect();
    process.exitCode = 1;
  });
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () =>
      server.close(async () => {
        await db.$disconnect();
      }),
    );
}
start().catch(async () => {
  console.error(
    "PostgreSQL unavailable. Check DATABASE_URL and database service.",
  );
  await db.$disconnect();
  process.exitCode = 1;
});
