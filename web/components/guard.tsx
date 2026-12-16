"use client";
import { Ban, SearchX } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useT } from "@/lib/lang";
import { useSession } from "@/lib/session";
import type { Person, Role } from "@/lib/types";
import { Button, buttonClass } from "./ui/button";
import { ErrorMessage, Message, SkeletonList } from "./ui/states";

export function NotFound() {
  const t = useT();
  return <Message icon={SearchX} title={t("notFoundTitle")} body={t("notFoundBody")}><Link href="/" className={buttonClass()}>{t("backToCatalog")}</Link></Message>;
}

/** Renders a page only for the given roles. This is for navigation; the data itself is protected by firestore.rules. */
export function Guard({ roles, children }: { roles: Role[]; children: (user: Person) => ReactNode }) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const { status, user, signOut } = useSession();
  useEffect(() => {
    if (status === "visitor") router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [status, router, pathname]);

  if (status === "error") return <ErrorMessage onRetry={() => window.location.reload()} />;
  if (status === "blocked") return <Message icon={Ban} title={t("accountBlockedTitle")} body={t("accountBlockedBody")}><Button onClick={signOut}>{t("signOut")}</Button></Message>;
  if (status !== "ready" || !user) return <SkeletonList />;
  return roles.includes(user.role) ? children(user) : <NotFound />;
}
