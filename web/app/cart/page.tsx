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
import { useFormat, useT } from "@/lib/lang";
import { placeOrder } from "@/lib/order-actions";
import { cartTotals, itemId, MAX_LINES, resolveCart } from "@/lib/orders";
import { useSession } from "@/lib/session";
import type { ClientProfile, Person, StoredItem } from "@/lib/types";
import { useCatalog } from "@/lib/use-catalog";

function Cart({ user, client, cart }: { user: Person; client: ClientProfile; cart: StoredItem[] }) {
  const t = useT();
  const { money } = useFormat();
  const router = useRouter();
  const { byId } = useCatalog();
  const { replaceCart } = useSession();
  const [delivery, setDelivery] = useState({ contactName: client.contactName, phone: client.phone || user.phone, address: client.address });
  const [notes, setNotes] = useState("");
  const [placing, setPlacing] = useState(false);
  const [missing, setMissing] = useState(false);
  const lines = useMemo(() => resolveCart(cart, byId), [cart, byId]);
  const totals = cartTotals(lines);
  const tooMany = lines.length - totals.unavailable > MAX_LINES;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!delivery.phone.trim() || !delivery.address.trim()) {
      setMissing(true);
      requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return;
    }
    setPlacing(true);
    try {
      const id = await placeOrder(user, client, lines, delivery, notes);
      router.replace(`/orders/${id}?placed=1`);
    } catch (error) {
      console.error(error);
      toast.error(t("actionFailed"));
      setPlacing(false);
    }
  };

  if (placing) return <div role="status"><Message icon={ShoppingCart} title={t("placing")} /></div>;
  if (!lines.length) return <Message icon={ShoppingCart} title={t("cartEmptyTitle")} body={t("cartEmptyBody")}><Link href="/" className={buttonClass()}>{t("browse")}</Link></Message>;

  return (
    <form onSubmit={submit} noValidate className="grid items-start gap-5 lg:grid-cols-[1fr_22rem]">
      <ul className="grid gap-3">
        {lines.map((line) => (
          <li key={line.productId} className="grid grid-cols-[4.5rem_1fr_auto] gap-x-3 gap-y-2 rounded-2xl border border-line bg-white p-3 shadow-card sm:grid-cols-[4.5rem_1fr_10rem_7rem_auto] sm:items-center">
            <ProductImage src={line.product?.image} className="size-18 rounded-lg" />
            <div className="min-w-0">
              <p className="leading-snug font-medium"><bdi>{line.name}</bdi></p>
              {line.available ? <Price value={line.unitPrice} className="text-sm font-normal text-muted" /> : <p className="text-sm text-danger">{t("productGone")}</p>}
            </div>
            <IconButton label={`${t("remove")}: ${line.name}`} onClick={() => {
              replaceCart(cart.filter((i) => itemId(i) !== line.productId));
              toast(t("removedFromCart", { name: line.name }), { action: { label: t("undo"), onClick: () => replaceCart(cart) } });
            }} className="justify-self-end sm:order-last"><Trash2 className="size-4.5" /></IconButton>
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

      <div className="grid gap-5 lg:sticky lg:top-24">
        <Card className="grid gap-4">
          <h2 className="font-bold">{t("deliveryDetails")}</h2>
          <TextField label={t("contactName")} optional autoComplete="name" value={delivery.contactName} onChange={(e) => setDelivery({ ...delivery, contactName: e.target.value })} />
          <TextField label={t("phone")} type="tel" dir="ltr" autoComplete="tel" className="rtl:text-right" value={delivery.phone} error={missing && !delivery.phone.trim() ? t("required") : undefined} onChange={(e) => setDelivery({ ...delivery, phone: e.target.value })} />
          <TextField label={t("address")} autoComplete="street-address" value={delivery.address} error={missing && !delivery.address.trim() ? t("required") : undefined} onChange={(e) => setDelivery({ ...delivery, address: e.target.value })} />
          <TextArea label={t("orderNotes")} optional hint={t("orderNotesHint")} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Card>
        <Card className="grid gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <span>{t("total")} <span className="text-sm text-muted">({t("units", { n: totals.units })})</span></span>
            <bdi className="tabular text-2xl font-bold">{money(totals.amount)}</bdi>
          </div>
          <p className="text-sm text-muted">{t("totalNote")} {totals.unpriced > 0 && t("unpricedNote", { n: totals.unpriced })}</p>
          {tooMany && <p role="alert" className="text-sm text-danger">{t("tooManyLines", { n: MAX_LINES })}</p>}
          <Button type="submit" size="lg" disabled={!totals.units || tooMany}>{t("placeOrder")}</Button>
        </Card>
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
