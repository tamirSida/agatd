/** Files that may be attached to an order, by type and extension. */
export const DOCUMENT_TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
/** Just under Vercel's 4.5 MB limit for a request. */
export const MAX_UPLOAD_BYTES = 4_000_000;
