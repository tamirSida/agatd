"use client";
import { ShoppingCart, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Guard } from "@/components/guard";
import { CaseNote, Price, ProductImage, Stepper } from "@/components/product";
import { Button, buttonClass, IconButton } from "@/components/ui/button";
import { TextArea, TextField } from "@/components/ui/field";
import { Card, ErrorMessage, Message, PageHeader, SkeletonList } from "@/components/ui/states";
import type { Key } from "@/lib/i18n";
import { announce, focusFirstError, useOnline } from "@/lib/dom";
import { useT } from "@/lib/lang";
import { placeOrder } from "@/lib/order-actions";
import { isPhone } from "@/lib/people";
import { cartTotals, itemId, MAX_LINES, resolveCart, type CartLine } from "@/lib/orders";
import { useSession } from "@/lib/session";
import type { ClientProfile, Person, StoredItem } from "@/lib/types";
import { useCatalog } from "@/lib/use-catalog";

type Checkout = { contactName: string; phone: string; address: string; notes: string };

/** What the customer changed here survives a trip to the catalog. Everything else keeps following their profile. */
function useCheckoutDraft(profile: Checkout) {
  const [edits, setEdits] = useState<Partial<Checkout>>(() => JSON.parse(sessionStorage.getItem("checkout") ?? "{}"));
  const edit = (change: Partial<Checkout>) => {
    const next = { ...edits, ...change };
    setEdits(next);
    sessionStorage.setItem("checkout", JSON.stringify(next));
  };
  return [{ ...profile, ...edits }, edit] as const;
}

function Cart({ user, client, cart }: { user: Person; client: ClientProfile; cart: StoredItem[] }) {
  const t = useT();
  const router = useRouter();
  const { byId } = useCatalog();
  const online = useOnline();
  const { updateCart } = useSession();
  const [draft, setDraft] = useCheckoutDraft({ contactName: client.contactName, phone: client.phone || user.phone, address: client.address, notes: "" });
  const [placing, setPlacing] = useState(false);
  const [checked, setChecked] = useState(false);
  const lines = useMemo(() => resolveCart(cart, byId), [cart, byId]);
  const totals = cartTotals(lines);
  const phoneError: Key | undefined = !draft.phone.trim() ? "required" : isPhone(draft.phone) ? undefined : "invalidPhone";
  const addressError: Key | undefined = draft.address.trim() ? undefined : "required";
  const tooMany = lines.length - totals.unavailable > MAX_LINES;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setChecked(true);
    if (phoneError || addressError) return focusFirstError();
    // Offline, Firestore would wait silently and the order would be lost if the page is closed.
    if (!navigator.onLine) return void toast.error(t("networkError"));
    setPlacing(true);
    toast.dismiss(); // an "undo" still on screen must not refill the cart after ordering
    try {
      const id = await placeOrder(user, client, lines, { contactName: draft.contactName.trim(), phone: draft.phone.trim(), address: draft.address.trim() }, draft.notes);
      sessionStorage.removeItem("checkout");
      router.replace(`/orders/${id}?placed=1`);
    } catch (error) {
      console.error(error);
      toast.error(t("actionFailed"));
      setPlacing(false);
    }
  };

  if (placing) return <div role="status"><Message icon={ShoppingCart} title={t("placing")} body={t("placingBody")} /></div>;
  if (!lines.length) return <Message icon={ShoppingCart} title={t("cartEmptyTitle")} body={t("cartEmptyBody")}><Link href="/" className={buttonClass()}>{t("browse")}</Link></Message>;

  const remove = (line: CartLine, index: number) => {
    const raw = cart.find((i) => itemId(i) === line.productId);
    if (!raw) return;
    updateCart((c) => c.filter((i) => itemId(i) !== line.productId));
    const message = t("removedFromCart", { name: line.name });
    announce(message);
    document.getElementById("main")?.focus({ preventScroll: true });
    // Puts back this line only, into whatever the cart holds by then.
    toast(message, { action: { label: t("undo"), onClick: () => updateCart((c) => (c.some((i) => itemId(i) === line.productId) ? c : c.toSpliced(index, 0, raw))) } });
  };
  const total = <Price value={totals.amount || null} className={totals.amount ? "text-xl sm:text-2xl" : ""} />;
  const submitButton = <Button type="submit" size="lg" className="max-sm:px-4" disabled={!totals.units || tooMany || !online}>{t("placeOrder")}</Button>;

  return (
    <form onSubmit={submit} noValidate className="grid items-start gap-5 pb-20 lg:grid-cols-[1fr_22rem] lg:pb-0">
      <ul className="grid gap-3">
        {lines.map((line, index) => (
          <li key={line.productId} className="grid grid-cols-[4.5rem_1fr_auto] gap-x-3 gap-y-2 rounded-2xl border border-line bg-white p-3 shadow-card sm:grid-cols-[4.5rem_1fr_10rem_7rem_auto] sm:items-center">
            <ProductImage src={line.product?.image} className="size-18 rounded-lg" />
            <div className="min-w-0">
              <p className="leading-snug font-medium"><bdi>{line.name}</bdi></p>
              {line.available ? <Price value={line.unitPrice} className="text-sm font-normal text-muted" /> : <p className="text-sm text-danger">{t("productGone")}</p>}
            </div>
            <IconButton label={`${t("remove")}: ${line.name}`} onClick={() => remove(line, index)} className="justify-self-end sm:order-last"><Trash2 className="size-4.5" /></IconButton>
            {line.product && (
              <>
                <div className="col-span-2 grid max-w-40 gap-1 sm:col-span-1">
                  <Stepper product={line.product} quantity={line.quantity} />
                  <CaseNote quantity={line.quantity} packSize={line.packSize} />
                </div>
                <p className="self-center text-end"><Price value={line.unitPrice === null ? null : line.unitPrice * line.quantity} /></p>
              </>
            )}
          </li>
        ))}
      </ul>

      <div className="grid gap-5 lg:sticky lg:top-20">
        <Card className="grid gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <span>{t("total")} <span className="text-sm text-muted">({t("units", { n: totals.units })})</span></span>
            {total}
          </div>
          <p className="text-sm text-muted">{t("totalNote")} {totals.unpriced > 0 && t("unpricedNote", { n: totals.unpriced })}</p>
          {tooMany && <p role="alert" className="text-sm text-danger">{t("tooManyLines", { n: MAX_LINES })}</p>}
          <div className="hidden lg:grid">{submitButton}</div>
        </Card>
        <Card className="grid gap-4">
          <h2 className="font-bold">{t("deliveryDetails")}</h2>
          <TextField label={t("contactName")} optional maxLength={120} autoComplete="name" value={draft.contactName} onChange={(e) => setDraft({ contactName: e.target.value })} />
          <TextField label={t("phone")} type="tel" dir="ltr" maxLength={40} autoComplete="tel" className="rtl:text-right" value={draft.phone} error={checked && phoneError ? t(phoneError) : undefined} onChange={(e) => setDraft({ phone: e.target.value })} />
          <TextField label={t("address")} maxLength={300} autoComplete="street-address" value={draft.address} error={checked && addressError ? t(addressError) : undefined} onChange={(e) => setDraft({ address: e.target.value })} />
          <TextArea label={t("orderNotes")} optional hint={t("orderNotesHint")} maxLength={2000} value={draft.notes} onChange={(e) => setDraft({ notes: e.target.value })} />
        </Card>
      </div>

      {/* On phones the total and the main action stay in reach, however long the cart is. */}
      <div className="bottom-nav fixed inset-x-0 z-20 flex items-center justify-between gap-4 border-t border-line bg-white px-4 py-2.5 md:bottom-0 lg:hidden">
        {total}{submitButton}
      </div>
    </form>
  );
}

export default function CartPage() {
  const t = useT();
  const { client, cart } = useSession();
  const { status, reload } = useCatalog();
  return (
    <Guard roles={["client"]}>
      {(user) => (
        <>
          <PageHeader title={t("cart")} />
          {/* Prices come from the catalog, so ordering waits for it. */}
          {status === "error" ? <ErrorMessage onRetry={() => reload()} /> : status === "loading" || !client || !cart ? <SkeletonList /> : <Cart user={user} client={client} cart={cart} />}
        </>
      )}
    </Guard>
  );
}
