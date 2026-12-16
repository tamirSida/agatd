"use client";
import clsx from "clsx";
import { CircleUser, ClipboardList, Heart, ImageIcon, Languages, LayoutGrid, LogIn, ShoppingCart, Users, WifiOff, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { toast, Toaster } from "sonner";
import { useOnline } from "@/lib/dom";
import type { Key } from "@/lib/i18n";
import { useLang, useSetLang, useT } from "@/lib/lang";
import { useSession } from "@/lib/session";
import type { Order, OrderStatus } from "@/lib/types";
import { useOrders } from "@/lib/use-live";
import { buttonClass } from "./ui/button";

type Item = { href: string; label: Key; icon: LucideIcon; badge?: number };

const PENDING: OrderStatus[] = ["pending"];

/** Counts orders waiting for staff, and announces new ones on whatever page they are. */
function usePendingOrders() {
  const t = useT();
  const router = useRouter();
  const { user, isStaff } = useSession();
  const orders = useOrders(isStaff ? user : null, PENDING, 100);
  // Creation time of the newest order seen so far. The list holds only the newest 100, so an order that is merely new to the list isn't news.
  const newest = useRef<number | null>(null);
  useEffect(() => {
    if (!user) newest.current = null;
    if (!orders.synced) return;
    const time = (o: Order) => o.createdAt?.getTime() ?? 0;
    const before = newest.current;
    if (before !== null) for (const o of orders.data) if (time(o) > before) toast.info(t("newOrder", { name: o.customer }), { duration: 15_000, action: { label: t("openOrder"), onClick: () => router.push(`/orders/${o.id}`) } });
    newest.current = Math.max(before ?? 0, ...orders.data.map(time));
  }, [orders.data, orders.synced, user]); // eslint-disable-line react-hooks/exhaustive-deps
  return orders.data.length;
}

function useNavItems(): Item[] {
  const { user, cart } = useSession();
  const pending = usePendingOrders();
  const catalog: Item = { href: "/", label: "catalog", icon: LayoutGrid };
  const orders: Item = { href: "/orders", label: "orders", icon: ClipboardList, badge: pending };
  const account: Item = { href: "/account", label: "account", icon: CircleUser };
  switch (user?.role) {
    case "admin": return [orders, { href: "/people", label: "people", icon: Users }, { href: "/images", label: "images", icon: ImageIcon }, catalog, account];
    case "agent": return [orders, { href: "/customers", label: "customers", icon: Users }, catalog, account];
    case "client": return [catalog, { href: "/favorites", label: "favorites", icon: Heart }, { href: "/cart", label: "cart", icon: ShoppingCart, badge: cart?.length }, orders, account];
    default: return [];
  }
}

const Badge = ({ count, className }: { count?: number; className?: string }) =>
  count ? <span dir="ltr" className={clsx("tabular grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-xs font-bold text-white", className)}>{count > 99 ? "99+" : count}</span> : null;

export function LanguageButton() {
  const t = useT();
  const lang = useLang();
  const setLang = useSetLang();
  return (
    <button type="button" onClick={() => setLang(lang === "he" ? "en" : "he")} className={buttonClass({ variant: "ghost" }, "px-3")}>
      <Languages className="size-4" aria-hidden /><span className="sr-only">{t("language")}: </span>
      <span lang={lang === "he" ? "en" : "he"}>{lang === "he" ? "English" : "עברית"}</span>
    </button>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const t = useT();
  const lang = useLang();
  const pathname = usePathname();
  const { status } = useSession();
  const items = useNavItems();
  const online = useOnline();
  // Following the link to the page you are on resets its filters.
  const follow = (href: string) => () => { if (href === pathname) window.dispatchEvent(new Event("page-home")); };
  const isCurrent = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <>
      <a href="#main" className="sr-only z-50 rounded-xl bg-white p-3 focus:not-sr-only focus:fixed focus:start-3 focus:top-3">{t("skipToContent")}</a>
      <header className="no-print sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4">
          <Link href="/" aria-label={t("appName")} className="shrink-0"><img src="/logo.webp" alt="" className="h-11 w-auto" /></Link>
          {items.length > 0 && (
            <nav aria-label={t("mainNav")} className="hidden flex-1 gap-1 md:flex">
              {items.map(({ href, label, icon: Icon, badge }) => (
                <Link key={href} href={href} onClick={follow(href)} aria-current={isCurrent(href) ? "page" : undefined}
                  className={clsx("flex h-11 items-center gap-2 rounded-xl px-3 font-medium transition-colors", isCurrent(href) ? "bg-brand-soft text-brand-deep" : "text-muted hover:text-ink")}>
                  <Icon className="size-4.5" aria-hidden />{t(label)}<Badge count={badge} />
                </Link>
              ))}
            </nav>
          )}
          <div className="ms-auto flex items-center gap-1">
            <LanguageButton />
            {status === "visitor" && pathname !== "/login" && <Link href="/login" className={buttonClass({ size: "sm" })}><LogIn className="size-4 rtl:-scale-x-100" aria-hidden />{t("signIn")}</Link>}
          </div>
        </div>
      </header>
      {!online && <p role="status" className="no-print flex items-center justify-center gap-2 bg-ink px-4 py-2 text-center text-sm text-white"><WifiOff className="size-4 shrink-0" aria-hidden />{t("offline")}</p>}

      <main id="main" tabIndex={-1} className={clsx("mx-auto max-w-7xl px-4 py-5 outline-none md:py-8", items.length > 0 && "pb-nav md:pb-8")}>{children}</main>

      {items.length > 0 && (
        <nav aria-label={t("mainNav")} className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
          <ul className="mx-auto flex max-w-lg">
            {items.map(({ href, label, icon: Icon, badge }) => (
              <li key={href} className="flex-1">
                <Link href={href} onClick={follow(href)} aria-current={isCurrent(href) ? "page" : undefined} className={clsx("relative grid h-16 place-content-center justify-items-center gap-1 text-xs font-medium", isCurrent(href) ? "text-brand" : "text-muted")}>
                  <Icon className="size-5.5" aria-hidden />{t(label)}<Badge count={badge} className="absolute start-1/2 top-1.5 ms-1" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <div id="announcer" role="status" className="sr-only" />
      <Toaster dir={lang === "he" ? "rtl" : "ltr"} position="top-center" richColors duration={6000} toastOptions={{ style: { fontFamily: "inherit", fontSize: 15 } }} />
    </>
  );
}
