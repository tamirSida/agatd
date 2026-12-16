"use client";
import { ClipboardList, SearchX } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Guard } from "@/components/guard";
import { OrderRow } from "@/components/order";
import { Button, buttonClass } from "@/components/ui/button";
import { SearchField } from "@/components/ui/field";
import { ErrorMessage, Message, PageHeader, Pills, SkeletonList } from "@/components/ui/states";
import { normalizeText } from "@/lib/catalog";
import { useT } from "@/lib/lang";
import { orderNumber } from "@/lib/orders";
import { CLOSED, OPEN, ORDER_STATUSES, type OrderStatus, type Person } from "@/lib/types";
import { useOrders } from "@/lib/use-live";

const PAGE = { open: 200, closed: 50, mine: 20 };
const ALL: OrderStatus[] = [...ORDER_STATUSES];
type Tab = "open" | "closed" | OrderStatus;
const TABS: Tab[] = ["open", ...OPEN, "closed"];

const readUrl = () => {
  const params = new URLSearchParams(window.location.search);
  const tab = params.get("tab") as Tab;
  return { tab: TABS.includes(tab) ? tab : ("open" as Tab), search: params.get("q") ?? "" };
};

function Orders({ user }: { user: Person }) {
  const t = useT();
  const staff = user.role !== "client";
  // In the URL, so coming back from an order returns to the same list.
  const [{ tab, search }, setView] = useState(readUrl);
  const [maxOpen, setMaxOpen] = useState(PAGE.open);
  const [maxClosed, setMaxClosed] = useState(staff ? PAGE.closed : PAGE.mine);
  useEffect(() => {
    const params = new URLSearchParams({ ...(tab !== "open" && { tab }), ...(search && { q: search }) });
    window.history.replaceState(null, "", params.size ? `?${params}` : window.location.pathname);
  }, [tab, search]);

  const open = useOrders(staff ? user : null, OPEN, maxOpen);
  const closed = useOrders(staff && tab === "closed" ? user : null, CLOSED, maxClosed);
  const mine = useOrders(staff ? null : user, ALL, maxClosed);

  const source = !staff ? mine : tab === "closed" ? closed : open;
  const max = source === open ? maxOpen : maxClosed;
  const capped = source.data.length >= max;
  const more = capped && <Button variant="secondary" onClick={() => (source === open ? setMaxOpen(max + PAGE.open) : setMaxClosed(max + PAGE.closed))}>{t("loadMore")}</Button>;

  const words = normalizeText(search);
  const orders = source.data.filter((o) =>
    (tab === "open" || tab === "closed" || !staff || o.status === tab) &&
    (!words || normalizeText(`${o.customer} ${o.clientEmail} ${orderNumber(o.id)}`).includes(words)));
  const suffix = open.data.length >= maxOpen ? "+" : "";
  const count = (status?: OrderStatus) => `${open.data.filter((o) => !status || o.status === status).length}${suffix}`;

  return (
    <>
      <PageHeader title={t(staff ? "orderQueue" : "myOrders")} />
      {staff && (
        <div className="mb-4 grid gap-3 lg:grid-cols-[1fr_20rem]">
          <Pills label={t("status")} value={tab} onChange={(next) => setView({ tab: next, search })} options={[
            { value: "open", label: t("openOrders"), count: count() },
            ...OPEN.map((s) => ({ value: s, label: t(`status_${s}`), count: count(s) })),
            { value: "closed", label: t("closedOrders") },
          ]} />
          <SearchField label={t("searchOrders")} value={search} onChange={(next) => setView({ tab, search: next })} />
        </div>
      )}
      {source.status === "error" ? <ErrorMessage onRetry={source.retry} />
        : source.status === "loading" ? <SkeletonList />
        : orders.length ? <><ul className="grid gap-3">{orders.map((o) => <OrderRow key={o.id} order={o} user={user} />)}</ul>{more && <div className="mt-5 text-center">{more}</div>}</>
        : words ? (
          <Message icon={SearchX} title={t("noMatchTitle")} body={capped ? t("searchedLatest", { n: source.data.length }) : t("noMatchBody")}>
            {more}{tab !== "closed" && <Button onClick={() => setView({ tab: "closed", search })}>{t("searchClosed")}</Button>}
          </Message>
        )
        : !staff ? <Message icon={ClipboardList} title={t("ordersEmptyTitle")} body={t("ordersEmptyBody")}><Link href="/" className={buttonClass()}>{t("browse")}</Link></Message>
        : tab === "open" ? <Message icon={ClipboardList} title={t("queueEmptyTitle")} body={t("queueEmptyBody")} />
        : <Message icon={ClipboardList} title={t(tab === "closed" ? "closedEmptyTitle" : "statusEmptyTitle")}>{more}</Message>}
    </>
  );
}

export default function OrdersPage() {
  return <Guard roles={["admin", "agent", "client"]}>{(user) => <Orders user={user} />}</Guard>;
}
