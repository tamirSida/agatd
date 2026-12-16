"use client";
import clsx from "clsx";
import { Check, CircleCheck, ClipboardList, PackageOpen, Truck, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { recoverFocus } from "@/lib/dom";
import type { Key } from "@/lib/i18n";
import { useFormat, useT } from "@/lib/lang";
import { changeStatus, OrderChangedError } from "@/lib/order-actions";
import { nextStatuses, orderNumber } from "@/lib/orders";
import { OPEN, type Order, type OrderStatus, type Person } from "@/lib/types";
import { Price } from "./product";
import { Button } from "./ui/button";
import { Confirm } from "./ui/sheet";

const LOOK: Record<OrderStatus, { icon: LucideIcon; className: string }> = {
  pending: { icon: ClipboardList, className: "bg-amber-100 text-amber-900" },
  processing: { icon: PackageOpen, className: "bg-brand-soft text-brand-deep" },
  shipped: { icon: Truck, className: "bg-violet-100 text-violet-900" },
  completed: { icon: CircleCheck, className: "bg-emerald-100 text-emerald-900" },
  cancelled: { icon: X, className: "bg-slate-200 text-slate-700" },
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  const t = useT();
  const { icon: Icon, className } = LOOK[status];
  return <span className={clsx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium whitespace-nowrap", className)}><Icon className="size-4" aria-hidden />{t(`status_${status}`)}</span>;
}

const STEPS: OrderStatus[] = ["pending", "processing", "shipped", "completed"];

/** Where the order stands, with the time each step was reached. */
export function Progress({ order }: { order: Order }) {
  const t = useT();
  const { dateTime } = useFormat();
  if (order.status === "cancelled") return null;
  const current = STEPS.indexOf(order.status);
  return (
    <ol className="grid gap-0 sm:grid-cols-4">
      {STEPS.map((step, i) => {
        const done = i <= current;
        const at = order.history.findLast((h) => h.status === step)?.at ?? (step === "pending" ? order.createdAt : null);
        const Icon = i < current || order.status === "completed" ? Check : LOOK[step].icon;
        return (
          <li key={step} aria-current={i === current ? "step" : undefined} className="relative flex gap-3 pb-5 last:pb-0 sm:grid sm:justify-items-center sm:pb-0 sm:text-center">
            {i > 0 && <span aria-hidden className={clsx("absolute start-[1.1875rem] -top-5 h-5 w-0.5 sm:start-[calc(-50%+1.5rem)] sm:top-[1.1875rem] sm:h-0.5 sm:w-[calc(100%-3rem)]", done ? "bg-brand" : "bg-line")} />}
            <span className={clsx("grid size-10 shrink-0 place-items-center rounded-full border-2", i === current ? "border-brand bg-brand text-white" : done ? "border-brand bg-white text-brand" : "border-line bg-white text-muted")}><Icon className="size-5" aria-hidden /></span>
            <span className="grid content-center sm:content-start">
              <span className={clsx("font-medium", !done && "text-muted")}>{t(`status_${step}`)}</span>
              {done && at && <span className="text-sm text-muted">{dateTime(at)}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Every change with its time and author. */
export function ChangeLog({ order }: { order: Order }) {
  const t = useT();
  const { dateTime } = useFormat();
  if (!order.history.length) return null;
  return (
    <ul className="grid gap-1 text-sm text-muted">
      {order.history.map((h, i) => <li key={i}><span className="font-medium text-ink">{t(`status_${h.status}`)}</span> · <bdi>{dateTime(h.at)}</bdi> · <bdi>{h.by}</bdi></li>)}
    </ul>
  );
}

const actionKey = (from: OrderStatus, to: OrderStatus): Key =>
  to === "processing" && from === "shipped" ? "action_back" : to === "processing" && from !== "pending" ? "action_reopen" : (`action_${to}` as Key);

/** After a move, the next button or row lands under the pointer. A short pause stops a double click from moving twice. */
const PAUSE = 800;
let quietUntil = 0;

/** Buttons for every move this person may make. `only` limits it to the main next step, for lists. */
export function StatusActions({ order, user, only, size }: { order: Order; user: Person; only?: "next"; size?: "sm" }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  // The order as it was when the question was asked, so a change in the meantime is noticed.
  const [cancelling, setCancelling] = useState<Order | null>(null);
  const options = nextStatuses(order.status, user.role).slice(0, only ? 1 : undefined);
  const run = async (from: Order, status: OrderStatus) => {
    if (busy || Date.now() < quietUntil) return;
    setBusy(true);
    try {
      await changeStatus(from, status, user);
      quietUntil = Date.now() + PAUSE;
      toast.success(t("statusUpdated", { status: t(`status_${status}`) }));
      await new Promise((resolve) => setTimeout(resolve, PAUSE));
    } catch (error) {
      toast.error(t(error instanceof OrderChangedError ? "orderChanged" : "actionFailed"));
    }
    setBusy(false);
    recoverFocus();
  };
  return (
    <>
      {options.map((status, i) => (
        // Keyed by position, so keyboard focus stays on the button when its action changes.
        <Button key={i} size={size} busy={busy} variant={status === "cancelled" ? "dangerGhost" : i === 0 && !["completed", "cancelled"].includes(order.status) ? "primary" : "secondary"}
          onClick={() => (status === "cancelled" ? setCancelling(order) : run(order, status))}>
          {t(actionKey(order.status, status))}
        </Button>
      ))}
      <Confirm open={!!cancelling} onClose={() => setCancelling(null)} onConfirm={() => cancelling && run(cancelling, "cancelled")} title={t("cancelOrderTitle")} body={t("cancelOrderBody")} confirm={t("action_cancelled")} cancel={t("keepOrder")} />
    </>
  );
}

/** An order where nothing has a list price has no meaningful total. */
export const OrderTotal = ({ order, className }: { order: Order; className?: string }) => <Price value={order.total || null} className={className} />;

export function OrderRow({ order, user, warning }: { order: Order; user: Person; warning?: string }) {
  const t = useT();
  const { dateTime } = useFormat();
  const staff = user.role !== "client";
  return (
    <li className="relative grid gap-x-4 gap-y-3 rounded-2xl border border-line bg-white p-4 shadow-card transition-shadow hover:shadow-lift sm:grid-cols-[1fr_auto_8rem_auto] sm:items-center">
      <div className="min-w-0">
        {/* The link covers the whole row; the action button sits above it. */}
        <Link href={`/orders/${order.id}`} className="block text-base font-bold after:absolute after:inset-0 after:rounded-2xl">
          <bdi className="block w-fit max-w-full truncate">{staff ? order.customer : t("orderNo", { n: orderNumber(order.id) })}</bdi>
        </Link>
        <p className="text-sm text-muted">{staff && <><bdi className="tabular">{orderNumber(order.id)}</bdi> · </>}<bdi>{dateTime(order.createdAt)}</bdi> · {t("lines", { n: order.items.length })}{warning && <> · <bdi className="font-medium text-amber-900">{warning}</bdi></>}</p>
      </div>
      <div className="flex items-center justify-between gap-3 sm:contents">
        <StatusBadge status={order.status} />
        <OrderTotal order={order} className="text-lg sm:text-end" />
      </div>
      {staff && OPEN.includes(order.status) && (
        <div className="relative grid sm:w-44"><StatusActions order={order} user={user} only="next" size="sm" /></div>
      )}
    </li>
  );
}
