import clsx from "clsx";
import { LoaderCircle } from "lucide-react";
import type { ComponentProps } from "react";

const VARIANTS = {
  primary: "bg-brand text-white hover:bg-brand-deep",
  secondary: "border border-line bg-white text-ink hover:border-brand/50 hover:bg-brand-soft",
  ghost: "text-brand hover:bg-brand-soft",
  danger: "bg-danger text-white hover:brightness-90",
  dangerGhost: "text-danger hover:bg-danger-soft",
};
const SIZES = { sm: "h-11 px-3 text-sm sm:h-9", md: "h-11 px-4 text-[15px]", lg: "h-13 px-6 text-base" };

type Look = { variant?: keyof typeof VARIANTS; size?: keyof typeof SIZES };

export const buttonClass = ({ variant = "primary", size = "md" }: Look = {}, className?: string) =>
  clsx("inline-flex items-center justify-center gap-2 rounded-xl font-medium whitespace-nowrap transition-colors disabled:opacity-50 aria-disabled:opacity-50", VARIANTS[variant], SIZES[size], className);

/** `busy` blocks clicks without `disabled`, which would drop keyboard focus. */
export function Button({ variant, size, busy, className, children, onClick, type = "button", ...props }: ComponentProps<"button"> & Look & { busy?: boolean }) {
  return (
    <button type={type} className={buttonClass({ variant, size }, className)} aria-disabled={busy || undefined} onClick={busy ? (e) => e.preventDefault() : onClick} {...props}>
      {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

/** Icon-only button with a 44px touch target. */
export function IconButton({ label, className, children, ...props }: ComponentProps<"button"> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label} className={clsx("grid size-11 shrink-0 place-items-center rounded-xl text-muted transition-colors hover:bg-brand-soft hover:text-brand disabled:opacity-40", className)} {...props}>
      {children}
    </button>
  );
}
