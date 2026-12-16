/** Where to go after signing in: only inside this site, so a crafted link can't send people elsewhere. Absolute, or null. */
export function safeNext(next: string | null, origin: string): string | null {
  if (!next?.startsWith("/") || !URL.canParse(next, origin)) return null;
  const url = new URL(next, origin);
  return url.origin === origin && url.pathname !== "/login" ? url.href : null;
}
