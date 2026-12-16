import { loadCatalog } from "@/lib/server/catalog";
import { getCaller } from "@/lib/server/firestore";

/** Product id → the retail chains that carry it. Staff only. */
export async function GET(request: Request) {
  const caller = await getCaller(request);
  if (!caller || caller.role === "client") return new Response(null, { status: 403 });
  const products = await loadCatalog();
  return Response.json(Object.fromEntries(products.filter((p) => p.chains.length).map((p) => [p.id, p.chains])), { headers: { "Cache-Control": "private, max-age=600" } });
}
