"use client";
import clsx from "clsx";
import { ChevronDown, Search, X } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { useT } from "@/lib/lang";
import { IconButton } from "./button";

// 16px text keeps iOS from zooming into the field.
const control = "w-full rounded-xl border bg-white text-base text-ink placeholder:text-muted transition-colors hover:border-brand/50 focus:border-brand disabled:bg-page disabled:text-muted";

type Frame = { label: string; hint?: string; error?: string; optional?: boolean };

function FieldFrame({ label, hint, error, optional, children }: Frame & { children: (a11y: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode }) {
  const t = useT();
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label} {optional && <span className="font-normal text-muted">({t("optional")})</span>}
      </label>
      {children({ id, ...(note ? { "aria-describedby": `${id}-note` } : {}), ...(error ? { "aria-invalid": true } : {}) })}
      {note && <p id={`${id}-note`} role={error ? "alert" : undefined} className={clsx("text-sm", error ? "text-danger" : "text-muted")}>{note}</p>}
    </div>
  );
}

export function TextField({ label, hint, error, optional, className, end, ...props }: ComponentProps<"input"> & Frame & { end?: ReactNode }) {
  return (
    <FieldFrame {...{ label, hint, error, optional }}>
      {(a11y) => (
        <div className="relative" dir={props.dir}>
          <input {...a11y} {...props} className={clsx(control, "h-11 px-3", end && "pe-12", error ? "border-danger" : "border-field", className)} />
          {end && <div className="absolute inset-y-0 end-0">{end}</div>}
        </div>
      )}
    </FieldFrame>
  );
}

export function TextArea({ label, hint, error, optional, className, ...props }: ComponentProps<"textarea"> & Frame) {
  return (
    <FieldFrame {...{ label, hint, error, optional }}>
      {(a11y) => <textarea rows={3} {...a11y} {...props} className={clsx(control, "min-h-20 px-3 py-2.5", error ? "border-danger" : "border-field", className)} />}
    </FieldFrame>
  );
}

type Option = { value: string; label: string };
export function Select({ options, className, active, ...props }: ComponentProps<"select"> & { options: Option[]; active?: boolean }) {
  return (
    <div className={clsx("relative", className)}>
      <select {...props} className={clsx(control, "h-11 appearance-none truncate ps-3 pe-9 text-ellipsis", active ? "border-brand bg-brand-soft" : "border-field")}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute inset-y-0 end-3 my-auto size-4 text-muted" aria-hidden />
    </div>
  );
}

export function SelectField({ label, hint, error, options, ...props }: ComponentProps<"select"> & Frame & { options: Option[] }) {
  return <FieldFrame {...{ label, hint, error }}>{(a11y) => <Select {...a11y} {...props} options={options} />}</FieldFrame>;
}

export function SearchField({ label, value, onChange, className }: { label: string; value: string; onChange(v: string): void; className?: string }) {
  const t = useT();
  return (
    <div role="search" className={clsx("relative", className)}>
      <Search className="pointer-events-none absolute inset-y-0 start-3.5 my-auto size-5 text-muted" aria-hidden />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} aria-label={label} enterKeyHint="search"
        className={clsx(control, "h-12 border-field ps-11 pe-12 [&::-webkit-search-cancel-button]:hidden")} />
      {value && <IconButton label={t("clear")} onClick={() => onChange("")} className="absolute inset-y-0 end-0.5 my-auto"><X className="size-4" /></IconButton>}
    </div>
  );
}
