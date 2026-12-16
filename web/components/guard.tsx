"use client";
import { Ban, SearchX } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { usePageTitle } from "@/lib/dom";
import { useT } from "@/lib/lang";
import { useSession } from "@/lib/session";
import type { Person, Role } from "@/lib/types";
import { Button, buttonClass } from "./ui/button";
import { ErrorMessage, Message, SkeletonList } from "./ui/states";

export function NotFound() {
  const t = useT();
  usePageTitle(t("notFoundTitle"));
  return <Message page icon={SearchX} title={t("notFoundTitle")} body={t("notFoundBody")}><Link href="/" className={buttonClass()}>{t("backToCatalog")}</Link></Message>;
}

/** Renders a page only for the given roles. This is for navigation; the data itself is protected by firestore.rules. */
export function Guard({ roles, children }: { roles: Role[]; children: (user: Person) => ReactNode }) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const { status, user, signOut } = useSession();
  const wasSignedIn = useRef(false);
  useEffect(() => {
    if (status === "ready") wasSignedIn.current = true;
    // After signing out, the next person starts from their own home page.
    if (status === "visitor") router.replace(wasSignedIn.current ? "/login" : `/login?next=${encodeURIComponent(pathname)}`);
  }, [status, router, pathname]);

  if (status === "error") return <ErrorMessage onRetry={() => window.location.reload()} />;
  if (status === "blocked") return <Message page icon={Ban} title={t("accountBlockedTitle")} body={t("accountBlockedBody")}><Button onClick={signOut}>{t("signOut")}</Button></Message>;
  if (status !== "ready" || !user) return <SkeletonList />;
  return roles.includes(user.role) ? children(user) : <NotFound />;
}
