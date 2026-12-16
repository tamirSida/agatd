import { loadCatalog } from "@/lib/server/catalog";

export const dynamic = "force-static";
export const revalidate = 600;

/** Public catalog. Which chains carry a product is for staff only: see /api/chains. */
export async function GET() {
  const products = await loadCatalog();
  return Response.json(products.map(({ chains, ...p }) => p));
}
