import { get } from "@vercel/blob";

/** Public product images. The store is private, so only the products/ folder is exposed here. */
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path;
  if (path.length !== 2 || path[0] !== "products" || !/^[\w-]+\.webp$/.test(path[1]!)) return new Response(null, { status: 404 });
  const blob = await get(path.join("/"), { access: "private" });
  if (!blob?.stream) return new Response(null, { status: 404 });
  // Every upload gets a new name, so a URL's content never changes.
  return new Response(blob.stream, { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable" } });
}
