import "server-only";

/** Logs why Vercel Blob refused a file, such as a store that isn't connected to the project. The route then answers 503. */
export function storageFailed(error: unknown): null {
  console.error("Vercel Blob upload failed", error);
  return null;
}
