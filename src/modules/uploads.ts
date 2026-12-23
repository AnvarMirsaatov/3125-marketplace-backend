import multer from "multer";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { z } from "zod";
import { env } from "../config.js";
import { db } from "../db.js";
import { route, uuid, safe, check } from "../core.js";
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 6, fileSize: env.MAX_FILE_SIZE, fields: 0, parts: 7 },
});
async function save(file?: Express.Multer.File) {
  check(file, 422, "Missing file");
  const format = extname(file.originalname)
    .slice(1)
    .toLowerCase()
    .replace(/^jpg$/, "jpeg");
  check(
    ["png", "webp", "jpeg"].includes(format) &&
      file.mimetype === "image/" + format,
    422,
    "Expected PNG, JPEG or WebP",
  );
  const sharp = createRequire(import.meta.url)("sharp");
  const image = sharp(file.buffer, {
    limitInputPixels: 20000000,
    failOn: "warning",
  });
  const metadata = await image.metadata().catch(() => null);
  check(metadata?.format === format, 422, "Invalid content");
  const data = await image
    .rotate()
    .resize({
      width: 1800,
      height: 1800,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 88 })
    .toBuffer()
    .catch(() => null);
  check(data, 422, "Invalid file");
  await mkdir(env.UPLOAD_DIR, { recursive: true });
  const name = randomUUID() + ".webp";
  await writeFile(join(env.UPLOAD_DIR, name), data, { flag: "wx" });
  return env.PUBLIC_BASE_URL + "/uploads/" + name;
}
route(
  "post",
  "/users/me/avatar",
  "Upload avatar",
  { upload: upload.single("avatar") },
  async ({ req, uid }) =>
    db.user.update({
      where: { id: uid },
      data: { avatar: await save(req.file) },
      select: safe,
    }),
);
route("delete", "/users/me/avatar", "Clear avatar", {}, async ({ uid }) =>
  db.user.update({ where: { id: uid }, data: { avatar: null }, select: safe }),
);
const path = "/admin/products/:id/images";
route(
  "post",
  path,
  "Upload up to six images",
  { upload: upload.array("images", 6) },
  async ({ req, id, tx }) => {
    await tx.product.findUniqueOrThrow({ where: { id, deletedAt: null } });
    check(Array.isArray(req.files) && req.files.length, 422, "Missing images");
    const last = await tx.productImage.aggregate({
      where: { productId: id },
      _max: { position: true },
    });
    let position = (last._max.position ?? -1) + 1;
    const rows = [];
    for (const file of req.files)
      rows.push(
        await tx.productImage.create({
          data: {
            productId: id,
            url: await save(file),
            isMain: position === 0,
            position: position++,
          },
        }),
      );
    return rows;
  },
);
route(
  "patch",
  path,
  "All image IDs in display order and main image",
  { body: z.strictObject({ ids: z.array(uuid).min(1), mainId: uuid }) },
  async ({ tx, id, body }) => {
    const where = { productId: id };
    const all = await tx.productImage.findMany({ where });
    check(
      all.length === body.ids.length &&
        all.every((i) => body.ids.includes(i.id)) &&
        body.ids.includes(body.mainId),
      422,
      "Invalid image list",
    );
    await tx.productImage.updateMany({ where, data: { isMain: false } });
    return Promise.all(
      body.ids.map((id, position) =>
        tx.productImage.update({
          where: { id },
          data: { position, isMain: body.mainId === id },
        }),
      ),
    );
  },
);
route(
  "put",
  path + "/:imageId",
  "Replace image using one images field",
  { upload: upload.single("images") },
  async ({ tx, req, id }) =>
    tx.productImage.update({
      where: { id: uuid.parse(req.params.imageId), productId: id },
      data: { url: await save(req.file) },
    }),
);
route(
  "delete",
  path + "/:imageId",
  "Remove image and promote next main",
  {},
  async ({ tx, req, id }) => {
    const row = await tx.productImage.delete({
      where: { id: uuid.parse(req.params.imageId), productId: id },
    });
    if (row.isMain) {
      const next = await tx.productImage.findFirst({
        where: { productId: id },
        orderBy: { position: "asc" },
      });
      if (next)
        await tx.productImage.update({
          where: { id: next.id },
          data: { isMain: true },
        });
    }
    return row;
  },
);
