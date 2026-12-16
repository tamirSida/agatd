"use client";
import { ClipboardList, Search, SearchX } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Guard } from "@/components/guard";
import { OrderRow } from "@/components/order";
import { Button, buttonClass } from "@/components/ui/button";
import { ErrorMessage, Message, PageHeader, Pills, SkeletonList } from "@/components/ui/states";
import { normalizeText } from "@/lib/catalog";
import { useT } from "@/lib/lang";
import { orderNumber } from "@/lib/orders";
import { ORDER_STATUSES, type OrderStatus, type Person } from "@/lib/types";
import { CLOSED, OPEN, useOrders } from "@/lib/use-live";

const PAGE = 50;
const ALL: OrderStatus[] = [...ORDER_STATUSES];

function Orders({ user }: { user: Person }) {
  const t = useT();
  const staff = user.role !== "client";
  const [tab, setTab] = useState<"open" | "closed" | OrderStatus>("open");
  const [search, setSearch] = useState("");
  const [max, setMax] = useState(PAGE);
  const open = useOrders(staff ? user : null, OPEN, 200);
  const closed = useOrders(staff && tab === "closed" ? user : null, CLOSED, max);
  const mine = useOrders(staff ? null : user, ALL, max);

  const source = !staff ? mine : tab === "closed" ? closed : open;
  const words = normalizeText(search);
  const orders = source.data.filter((o) =>
    (tab === "open" || tab === "closed" || !staff || o.status === tab) &&
    (!words || normalizeText(`${o.customer} ${o.clientEmail} ${orderNumber(o.id)}`).includes(words)));
  const count = (status: OrderStatus) => open.data.filter((o) => o.status === status).length;

  return (
    <>
      <PageHeader title={t(staff ? "orderQueue" : "myOrders")} />
      {staff && (
        <div className="mb-4 grid gap-3 lg:grid-cols-[1fr_20rem]">
          <Pills label={t("status")} value={tab} onChange={setTab} options={[
            { value: "open", label: t("openOrders"), count: open.data.length },
            ...OPEN.map((s) => ({ value: s, label: t(`status_${s}`), count: count(s) })),
            { value: "closed", label: t("closedOrders") },
          ]} />
          <div role="search" className="relative">
            <Search className="pointer-events-none absolute inset-y-0 start-3.5 my-auto size-5 text-muted" aria-hidden />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t("searchOrders")} placeholder={t("searchOrders")} className="h-11 w-full rounded-xl border border-line bg-white ps-11 pe-3 text-base hover:border-brand/50 focus:border-brand" />
          </div>
        </div>
      )}
      {source.status === "error" ? <ErrorMessage onRetry={source.retry} />
        : source.status === "loading" ? <SkeletonList />
        : orders.length ? <ul className="grid gap-3">{orders.map((o) => <OrderRow key={o.id} order={o} user={user} />)}</ul>
        : words ? <Message icon={SearchX} title={t("noMatchTitle")} body={t("noMatchBody")} />
        : staff ? <Message icon={ClipboardList} title={t(tab === "closed" ? "closedEmptyTitle" : "queueEmptyTitle")} body={tab === "closed" ? undefined : t("queueEmptyBody")} />
        : <Message icon={ClipboardList} title={t("ordersEmptyTitle")} body={t("ordersEmptyBody")}><Link href="/" className={buttonClass()}>{t("browse")}</Link></Message>}
      {source !== open && source.data.length === max && <div className="mt-5 text-center"><Button variant="secondary" onClick={() => setMax(max + PAGE)}>{t("loadMore")}</Button></div>}
    </>
  );
}

export default function OrdersPage() {
  return <Guard roles={["admin", "agent", "client"]}>{(user) => <Orders user={user} />}</Guard>;
}
