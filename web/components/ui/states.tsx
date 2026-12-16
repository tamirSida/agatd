"use client";
import clsx from "clsx";
import { CircleAlert, type LucideIcon } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { usePageTitle } from "@/lib/dom";
import { useT } from "@/lib/lang";
import { Button } from "./button";

export const Skeleton = ({ className }: { className?: string }) => <div className={clsx("animate-pulse rounded-xl bg-line/70", className)} />;

export function SkeletonList({ rows = 4, className = "h-24" }: { rows?: number; className?: string }) {
  const t = useT();
  return (
    <div role="status" aria-label={t("loading")} className="grid gap-3">
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className={className} />)}
    </div>
  );
}

/** `page`: this message is the whole page, so its title is the main heading. */
export function Message({ icon: Icon, title, body, page, children }: { icon: LucideIcon; title: string; body?: string; page?: boolean; children?: ReactNode }) {
  const Heading = page ? "h1" : "h2";
  return (
    <div className="mx-auto grid max-w-sm justify-items-center gap-2 px-4 py-16 text-center animate-fade">
      <div className="mb-2 grid size-16 place-items-center rounded-full bg-brand-soft text-brand"><Icon className="size-7" aria-hidden /></div>
      <Heading className="text-lg font-bold">{title}</Heading>
      {body && <p className="text-muted">{body}</p>}
      {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

export function ErrorMessage({ onRetry }: { onRetry(): void }) {
  const t = useT();
  return <div role="alert"><Message icon={CircleAlert} title={t("errorTitle")} body={t("errorBody")}><Button onClick={onRetry}>{t("retry")}</Button></Message></div>;
}

/** `flush` leaves the padding to the content, for rows that reach the edges. */
export const Card = ({ className, flush, children }: { className?: string; flush?: boolean; children: ReactNode }) =>
  <section className={clsx("rounded-2xl border border-line bg-white shadow-card", !flush && "p-4 sm:p-5", className)}>{children}</section>;

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  usePageTitle(title);
  return (
    <div className="mb-5 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">{title}</h1>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

/** Mutually exclusive options shown as a row of pills. */
export function Pills<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange(v: NoInfer<T>): void; options: { value: NoInfer<T>; label: string; count?: number | string }[] }) {
  const row = useRef<HTMLDivElement>(null);
  // On phones the row scrolls; start with the chosen pill in view. Only the row moves, not the page.
  useEffect(() => {
    const chosen = row.current?.querySelector("[aria-pressed=true]")?.getBoundingClientRect();
    const box = row.current?.getBoundingClientRect();
    if (chosen && box) row.current!.scrollBy({ left: chosen.left + chosen.width / 2 - box.left - box.width / 2 });
  }, []);
  return (
    <div ref={row} role="group" aria-label={label} className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={clsx("inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[15px] font-medium transition-colors", o.value === value ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-brand/50")}>
          {o.label}
          {o.count !== undefined && <span dir="ltr" className={clsx("tabular text-sm", o.value === value ? "text-white/80" : "text-muted")}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}
