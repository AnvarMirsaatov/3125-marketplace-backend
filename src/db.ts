import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, Prisma } from "./generated/client.js";
import { env } from "./config.js";
export const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
});
export type Tx = Prisma.TransactionClient;
export const money = (v: Prisma.Decimal | string | number) =>
  new Prisma.Decimal(v);
export async function atomic<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(work, {
        isolationLevel: "Serializable",
        timeout: 15000,
      });
    } catch (e) {
      if (
        attempt >= 4 ||
        !(e instanceof Prisma.PrismaClientKnownRequestError) ||
        !["P2034", "P2002"].includes(e.code)
      )
        throw e;
      await new Promise((resolve) => setTimeout(resolve, 10 * 2 ** attempt));
    }
  }
}
