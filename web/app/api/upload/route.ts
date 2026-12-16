import { put } from "@vercel/blob";
import { revalidateTag } from "next/cache";
import sharp from "sharp";
import { MAX_UPLOAD_BYTES } from "@/lib/documents";
import { IMAGES_TAG } from "@/lib/server/catalog";
import { storageFailed } from "@/lib/server/storage";
import { getCaller } from "@/lib/server/firestore";

/** Stores a product image as WebP. The admin's page then records its URL in catalog/images. */
export async function POST(request: Request) {
  const caller = await getCaller(request);
  if (caller?.role !== "admin") return new Response(null, { status: 403 });
  const id = new URL(request.url).searchParams.get("product") ?? "";
  if (!/^[\w-]{1,40}$/.test(id)) return new Response(null, { status: 400 });
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > MAX_UPLOAD_BYTES) return new Response(null, { status: 413 });
  const image = await sharp(bytes).rotate().resize(800, 800, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer().catch(() => null);
  if (!image) return new Response(null, { status: 415 });
  const blob = await put(`products/${id}.webp`, image, { access: "private", addRandomSuffix: true, contentType: "image/webp" }).catch(storageFailed);
  if (!blob) return new Response(null, { status: 503 });
  return Response.json({ url: `/api/images/${blob.pathname}` });
}

/** Called after the image map changed, so the catalog is rebuilt. */
export async function PUT(request: Request) {
  const caller = await getCaller(request);
  if (caller?.role !== "admin") return new Response(null, { status: 403 });
  // Refreshes in the background. Dropping the cached catalog would take the shop down if a sheet is failing right now.
  revalidateTag(IMAGES_TAG, "max");
  return new Response(null, { status: 204 });
}
