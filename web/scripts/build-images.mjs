// Turns the v1 photos in ../tl into optimized WebP files under public/products, plus a manifest of their ids.
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const source = path.resolve(import.meta.dirname, "../../tl");
const target = path.resolve(import.meta.dirname, "../public/products");
await mkdir(target, { recursive: true });

// "3459280566374 - copy.jpg" is used only when there is no exact "3459280566374.jpg".
const files = (await readdir(source)).sort((a, b) => a.length - b.length);
const byId = new Map();
for (const file of files) {
  const id = file.match(/\d{6,}/)?.[0];
  if (id && !byId.has(id)) byId.set(id, file);
}
const ids = [];
await Promise.all([...byId].map(async ([id, file]) => {
  try {
    await sharp(path.join(source, file)).rotate().resize(640, 640, { fit: "inside", withoutEnlargement: true }).webp({ quality: 76 }).toFile(path.join(target, `${id}.webp`));
    ids.push(id);
  } catch (error) {
    console.warn("skipped", file, error.message);
  }
}));
await writeFile(path.resolve(import.meta.dirname, "../lib/photo-ids.json"), JSON.stringify(ids.sort()));
await sharp(path.resolve(import.meta.dirname, "../../images/logo.png")).trim().resize({ height: 240 }).webp({ quality: 90 }).toFile(path.resolve(target, "../logo.webp"));
console.log(ids.length, "photos");
