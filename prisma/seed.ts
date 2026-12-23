import { mkdir, writeFile, stat } from "node:fs/promises";
import { join } from "node:path";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "../src/db.js";
import { env } from "../src/config.js";
import { discount } from "../src/pricing.js";
import { brands, groups, products, slug } from "./catalog.js";
import { illustration } from "./art.js";
export async function seed() {
  const folder = join(env.UPLOAD_DIR, "catalog");
  await mkdir(folder, { recursive: true });
  const url = (s: string, v = 0) =>
    env.PUBLIC_BASE_URL + "/uploads/catalog/" + s + "-" + v + ".svg";
  for (const name of brands)
    await db.brand.upsert({
      where: { name },
      create: {
        name,
        slug: slug(name),
        description: name + " gaming equipment",
      },
      update: {},
    });
  for (const [name, description] of groups)
    await db.category.upsert({
      where: { name },
      create: {
        name,
        description,
        slug: slug(name),
        image: url(products.find((p) => p.category === name)!.slug),
      },
      update: {},
    });
  for (const { i, j, category, brand, ...p } of products) {
    const images = await Promise.all(
      [0, 1, 2].map(async (position) => {
        const file = join(folder, p.slug + "-" + position + ".svg");
        await writeFile(file, illustration(i, j, position, p.name));
        if (!(await stat(file)).size) throw Error(file);
        return { position, isMain: position === 0, url: url(p.slug, position) };
      }),
    );
    await db.product.upsert({
      where: { slug: p.slug },
      update: {},
      create: {
        ...p,
        discount: discount(p.price, p.oldPrice),
        category: { connect: { name: category } },
        brand: { connect: { name: brand } },
        images: { create: images },
      },
    });
  }
  if (env.NODE_ENV !== "production")
    for (const prefix of ["ADMIN", "TEST"]) {
      const email = z
        .email()
        .parse(process.env[prefix + "_EMAIL"])
        .toLowerCase();
      const password = z
        .string()
        .min(12)
        .max(72)
        .parse(process.env[prefix + "_PASSWORD"]);
      await db.user.upsert({
        where: { email },
        update: {},
        create: {
          email,
          fullName: "Development " + prefix,
          passwordHash: await bcrypt.hash(password, 12),
          role: prefix === "ADMIN" ? "ADMIN" : "USER",
        },
      });
    }
  console.log(
    "Products:",
    await db.product.count(),
    "Images:",
    await db.productImage.count(),
  );
}
if (process.argv[1]?.match(/seed\.(ts|js)$/))
  await seed().finally(() => db.$disconnect());
