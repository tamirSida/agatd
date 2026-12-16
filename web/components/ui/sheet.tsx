"use client";
import clsx from "clsx";
import { X } from "lucide-react";
import { AlertDialog, Dialog } from "radix-ui";
import type { ReactNode } from "react";
import { useT } from "@/lib/lang";
import { Button, IconButton } from "./button";

const overlay = "fixed inset-0 z-40 bg-ink/45 animate-fade";

/** A bottom sheet on phones and a centered dialog on larger screens. */
export function Sheet({ open, onClose, title, children, footer, wide }: { open: boolean; onClose(): void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const t = useT();
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className={overlay} />
        <Dialog.Content aria-describedby={undefined}
          className={clsx("fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-2xl bg-white shadow-lift outline-none animate-rise sm:inset-0 sm:m-auto sm:h-fit sm:max-h-[88dvh] sm:rounded-2xl", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}>
          <div className="flex items-center gap-2 border-b border-line py-2 ps-5 pe-2">
            <Dialog.Title className="flex-1 text-lg font-bold" dir="auto">{title}</Dialog.Title>
            <Dialog.Close asChild><IconButton label={t("close")}><X className="size-5" /></IconButton></Dialog.Close>
          </div>
          <div className="overflow-y-auto overscroll-contain p-5">{children}</div>
          {footer && <div className="flex flex-wrap gap-2 border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Confirm({ open, onClose, onConfirm, title, body, confirm, cancel }: { open: boolean; onClose(): void; onConfirm(): void; title: string; body: string; confirm: string; cancel: string }) {
  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={overlay} />
        <AlertDialog.Content className="fixed inset-x-4 inset-y-0 z-50 m-auto h-fit max-w-sm rounded-2xl bg-white p-6 shadow-lift animate-rise">
          <AlertDialog.Title className="text-lg font-bold">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-muted">{body}</AlertDialog.Description>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <AlertDialog.Cancel asChild><Button variant="secondary">{cancel}</Button></AlertDialog.Cancel>
            <AlertDialog.Action asChild><Button variant="danger" onClick={onConfirm}>{confirm}</Button></AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
