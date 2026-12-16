import { put } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { getCaller } from "@/lib/server/firestore";

const MAX_BYTES = 4_000_000;

/** Stores a product image as WebP. The admin's page then records its URL in catalog/images. */
export async function POST(request: Request) {
  const caller = await getCaller(request);
  if (caller?.role !== "admin") return new Response(null, { status: 403 });
  const id = new URL(request.url).searchParams.get("product") ?? "";
  if (!/^[\w-]{1,40}$/.test(id)) return new Response(null, { status: 400 });
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > MAX_BYTES) return new Response(null, { status: 413 });
  const image = await sharp(bytes).rotate().resize(800, 800, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer().catch(() => null);
  if (!image) return new Response(null, { status: 415 });
  const blob = await put(`products/${id}.webp`, image, { access: "private", addRandomSuffix: true, contentType: "image/webp" });
  return Response.json({ url: `/api/images/${blob.pathname}` });
}

/** Called after the image map changed, so the next catalog request is rebuilt. */
export async function PUT(request: Request) {
  const caller = await getCaller(request);
  if (caller?.role !== "admin") return new Response(null, { status: 403 });
  revalidatePath("/api/catalog");
  return new Response(null, { status: 204 });
}
