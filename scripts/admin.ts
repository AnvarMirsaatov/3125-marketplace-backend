import { z } from "zod";
import bcrypt from "bcryptjs";
import { db, atomic } from "../src/db.js";
// Bootstrap only. Never upgrade an existing account by matching its email.
const email = z.email().toLowerCase().parse(process.env.ADMIN_EMAIL);
const password = z
  .string()
  .min(16)
  .refine((s) => Buffer.byteLength(s) <= 72)
  .parse(process.env.ADMIN_PASSWORD);
try {
  const passwordHash = await bcrypt.hash(password, 12);
  await atomic(async (tx) => {
    if (await tx.user.count({ where: { role: "ADMIN", isBlocked: false } }))
      throw Error("Admin already exists");
    await tx.user.create({
      data: { email, passwordHash, fullName: "Store Admin", role: "ADMIN" },
    });
  });
  console.log("Admin created");
} catch {
  console.error(
    "Bootstrap failed. Check database, email and existing administrators.",
  );
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
