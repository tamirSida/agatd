import { get, put } from "@vercel/blob";
import { DOCUMENT_TYPES, MAX_UPLOAD_BYTES } from "@/lib/documents";
import { storageFailed } from "@/lib/server/storage";
import { getCaller, getDocument } from "@/lib/server/firestore";

type Context = { params: Promise<{ id: string }> };

/** The order, if Firestore lets this caller read it. */
async function authorize(request: Request, { params }: Context) {
  const { id } = await params;
  const caller = /^\w+$/.test(id) ? await getCaller(request) : null;
  const order = caller && (await getDocument(`orders/${id}`, caller.token));
  return order ? { id, caller, order } : null;
}

export async function POST(request: Request, context: Context) {
  const access = await authorize(request, context);
  if (!access || access.caller.role === "client") return new Response(null, { status: 403 });
  const type = request.headers.get("content-type") ?? "";
  const extension = DOCUMENT_TYPES[type];
  if (!extension) return new Response(null, { status: 415 });
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > MAX_UPLOAD_BYTES) return new Response(null, { status: 413 });
  const blob = await put(`orders/${access.id}/document.${extension}`, Buffer.from(bytes), { access: "private", addRandomSuffix: true, contentType: type }).catch(storageFailed);
  if (!blob) return new Response(null, { status: 503 });
  return Response.json({ pathname: blob.pathname });
}

export async function GET(request: Request, context: Context) {
  const access = await authorize(request, context);
  const pathname = new URL(request.url).searchParams.get("path") ?? "";
  const listed = (access?.order.documents as { pathname?: string }[] | undefined)?.some((d) => d.pathname === pathname);
  if (!access || !listed || !/^orders\/\w+\/[\w-]+\.\w+$/.test(pathname) || !pathname.startsWith(`orders/${access.id}/`)) return new Response(null, { status: 404 });
  const blob = await get(pathname, { access: "private" });
  if (!blob?.stream) return new Response(null, { status: 404 });
  return new Response(blob.stream, { headers: { "Content-Type": blob.blob.contentType ?? "application/octet-stream", "Cache-Control": "private, no-store" } });
}
