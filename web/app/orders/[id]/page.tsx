"use client";
import { doc } from "firebase/firestore";
import { ArrowRight, CircleCheck, Download, FileText, MessageCircle, Paperclip, Phone, Printer, RotateCcw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Guard, NotFound } from "@/components/guard";
import { ChangeLog, OrderTotal, Progress, StatusActions, StatusBadge } from "@/components/order";
import { CaseNote, Price, ProductImage } from "@/components/product";
import { Button, buttonClass, IconButton } from "@/components/ui/button";
import { SelectField, TextArea } from "@/components/ui/field";
import { Card, ErrorMessage, SkeletonList } from "@/components/ui/states";
import { usePageTitle } from "@/lib/dom";
import { db, uploadErrorKey } from "@/lib/firebase";
import { useFormat, useT } from "@/lib/lang";
import { shrinkImage } from "@/lib/image-actions";
import { DOCUMENT_TYPES, MAX_UPLOAD_BYTES } from "@/lib/documents";
import { assignOrder, attachDocument, openDocument, saveStaffNote } from "@/lib/order-actions";
import { findProduct, itemId, orderCsv, type LineIssue, orderNumber, lineIssues, setCartQuantity, toOrder } from "@/lib/orders";
import { whatsappUrl } from "@/lib/people";
import { toPerson } from "@/lib/records";
import { useSession } from "@/lib/session";
import type { Order, Person } from "@/lib/types";
import { watchDocument } from "@/lib/watch";
import { useCatalog } from "@/lib/use-catalog";
import { useStaff } from "@/lib/use-live";

function ContactLinks({ phone, message }: { phone: string; message?: string }) {
  const t = useT();
  if (!phone) return null;
  return (
    <div className="no-print flex flex-wrap gap-2">
      <a href={`tel:${phone}`} className={buttonClass({ variant: "secondary", size: "sm" })}><Phone className="size-4" aria-hidden />{t("call")}</a>
      <a href={whatsappUrl(phone, message)} target="_blank" rel="noreferrer" className={buttonClass({ variant: "secondary", size: "sm" })}><MessageCircle className="size-4" aria-hidden />{t("whatsapp")}</a>
    </div>
  );
}

function Items({ order, staff }: { order: Order; staff: boolean }) {
  const t = useT();
  const { money } = useFormat();
  const { byId } = useCatalog();
  const issues = staff && byId.size ? lineIssues(order.items, byId) : new Map<number, LineIssue>();
  return (
    <Card flush>
      <div className="flex flex-wrap items-center justify-between gap-2 p-4 sm:px-5">
        <h2 className="font-bold">{t("items")}</h2>
        {issues.size > 0 && <p className="no-print flex items-center gap-1.5 text-sm text-amber-900"><TriangleAlert className="size-4" aria-hidden />{t("priceChangedSummary", { n: issues.size })}</p>}
      </div>
      <ul>
        {order.items.map((item, i) => {
          const issue = issues.get(i);
          return <li key={`${item.productId}-${i}`} className="grid grid-cols-[3rem_1fr_auto] items-center gap-x-3 border-t border-line px-4 py-3 sm:px-5 print:grid-cols-[1fr_auto] print:py-1">
            <ProductImage src={findProduct(item, byId)?.image} className="size-12 rounded-lg print:hidden" />
            <div className="min-w-0">
              <p className="leading-snug font-medium"><bdi>{item.name}</bdi></p>
              <p className="flex flex-wrap gap-x-2 text-sm text-muted">
                {staff && <bdi className="tabular">{item.barcode}</bdi>}
                <Price value={item.unitPrice} className="text-sm font-normal" />
                {issue && <span className="no-print font-medium text-amber-900">{issue === "mismatch" ? t("lineMismatch") : t("priceChanged", { price: money(issue.price) })}</span>}
              </p>
            </div>
            <div className="grid justify-items-end text-end">
              <span className="tabular font-bold">{t("units", { n: item.quantity })}</span>
              <CaseNote quantity={item.quantity} packSize={item.packSize} />
              {item.unitPrice !== null && <bdi className="tabular text-sm">{money(item.unitPrice * item.quantity)}</bdi>}
            </div>
          </li>;
        })}
      </ul>
      <div className="border-t border-line p-4 sm:px-5">
        <div className="flex items-baseline justify-between"><span>{t("total")} <span className="text-sm text-muted">({t("units", { n: order.units })})</span></span><OrderTotal order={order} className="text-xl" /></div>
        <p className="text-sm text-muted">{t("totalNote")} {order.unpriced > 0 && t("unpricedNote", { n: order.unpriced })}</p>
      </div>
    </Card>
  );
}

function Documents({ order, staff }: { order: Order; staff: boolean }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const attach = async (file: File | undefined) => {
    if (!file) return;
    if (!DOCUMENT_TYPES[file.type]) return toast.error(t("fileTypeInvalid"));
    setBusy(true);
    // Phone photos are often over the limit; 2400px keeps a delivery note readable.
    const upload = file.type.startsWith("image/") && file.size > 1_500_000 ? await shrinkImage(file, 2400).catch(() => file) : file;
    if (upload.size > MAX_UPLOAD_BYTES) { setBusy(false); return toast.error(t("fileTooBig")); }
    await attachDocument(order, upload, file.name).then(() => toast.success(t("saved")), (error) => toast.error(t(uploadErrorKey(error))));
    setBusy(false);
  };
  if (!staff && !order.documents.length) return null;
  return (
    <Card className="no-print grid gap-3">
      <h2 className="font-bold">{t("documents")}</h2>
      {order.documents.length ? (
        <ul className="grid gap-1">
          {order.documents.map((d) => (
            <li key={d.pathname}><button type="button" onClick={() => openDocument(order, d.pathname).catch(() => toast.error(t("actionFailed")))} className="flex min-h-11 w-full items-center gap-2 rounded-lg text-start font-medium text-brand hover:underline"><FileText className="size-5 shrink-0" aria-hidden /><bdi className="min-w-0 truncate">{d.name}</bdi></button></li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted">{t("noDocuments")}</p>}
      {staff && (
        <div className="grid gap-1.5">
          <input ref={input} type="file" accept={Object.keys(DOCUMENT_TYPES).join(",")} hidden onChange={(e) => { attach(e.target.files?.[0]); e.target.value = ""; }} />
          <Button variant="secondary" busy={busy} onClick={() => input.current?.click()}>{!busy && <Paperclip className="size-4" aria-hidden />}{t(busy ? "uploading" : "addDocument")}</Button>
          <p className="text-sm text-muted">{t("documentHint")}</p>
        </div>
      )}
    </Card>
  );
}

function StaffNote({ order }: { order: Order }) {
  const t = useT();
  const [draft, setDraft] = useState(order.staffNote);
  const [busy, setBusy] = useState(false);
  const [theirs, setTheirs] = useState<string | null>(null);
  const saved = useRef(order.staffNote);
  // A colleague's note appears here, but never replaces what this person is typing.
  useEffect(() => {
    const before = saved.current;
    saved.current = order.staffNote;
    if (draft === before || draft.trim() === order.staffNote) { setDraft(order.staffNote); setTheirs(null); }
    else if (before !== order.staffNote) setTheirs(order.staffNote);
  }, [order.staffNote]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    setBusy(true);
    await saveStaffNote(order, draft).then(() => toast.success(t("saved")), () => toast.error(t("actionFailed")));
    setBusy(false);
  };
  return (
    <Card className="no-print grid gap-3">
      <TextArea label={t("staffNote")} hint={t("staffNoteHint")} maxLength={2000} value={draft} onChange={(e) => setDraft(e.target.value)} />
      {theirs !== null && <p role="alert" className="rounded-xl bg-amber-100 px-3 py-2 text-sm whitespace-pre-line text-amber-900">{t("noteChanged")} <bdi className="font-medium">{theirs || "–"}</bdi></p>}
      <Button variant="secondary" busy={busy} disabled={draft.trim() === order.staffNote} onClick={save}>{t("save")}</Button>
    </Card>
  );
}

/** Lets an admin hand the order to a colleague. */
function Assign({ order }: { order: Order }) {
  const t = useT();
  const people = useStaff(true);
  const workers = people.data.filter((p) => p.active || p.id === order.agentId);
  return (
    <Card className="no-print">
      <SelectField label={t("assignedTo")} value={workers.some((w) => w.id === order.agentId) ? order.agentId! : ""} disabled={people.status !== "ready"}
        options={[{ value: "", label: t("unassigned") }, ...workers.map((w) => ({ value: w.id, label: w.active ? w.name : t("inactiveName", { name: w.name }) }))]}
        onChange={(e) => assignOrder(order, e.target.value || null).then(() => toast.success(t("saved")), () => toast.error(t("actionFailed")))} />
    </Card>
  );
}

/** The customer's contact person at AGAT&D. */
function Contact({ agentId, message }: { agentId: string; message: string }) {
  const t = useT();
  const [worker, setWorker] = useState<Person | null>(null);
  useEffect(() => watchDocument(doc(db, "users", agentId), (s) => setWorker(s.exists() ? toPerson(s.id, s.data()) : null), () => setWorker(null)), [agentId]);
  if (!worker) return null;
  return <Card className="no-print grid gap-3"><div><h2 className="font-bold">{t("contactUs")}</h2><p><bdi>{worker.name}</bdi></p></div><ContactLinks phone={worker.phone} message={message} /></Card>;
}

function OrderDetails({ order, user }: { order: Order; user: Person }) {
  const t = useT();
  const router = useRouter();
  const { dateTime } = useFormat();
  const { cart, client, updateCart } = useSession();
  const reordering = useRef(false);
  const { byId } = useCatalog();
  const [listUrl, setListUrl] = useState("/orders");
  useEffect(() => setListUrl(sessionStorage.getItem("orders-list") ?? "/orders"), []);
  const [placed, setPlaced] = useState(false);
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("placed")) return;
    setPlaced(true);
    window.history.replaceState(null, "", window.location.pathname);
  }, []);
  const staff = user.role !== "client";
  const number = orderNumber(order.id);
  const title = t("orderNo", { n: number });
  usePageTitle(title);

  const reorder = () => {
    if (!cart || reordering.current) return;
    const known = order.items.flatMap((item) => { const product = findProduct(item, byId); return product && item.quantity ? [{ product, quantity: item.quantity }] : []; });
    if (!known.length) return void toast.error(t("reorderNone"));
    reordering.current = true;
    updateCart((current) => known.reduce((next, { product, quantity }) => setCartQuantity(next, product, (next.find((i) => itemId(i) === product.id)?.quantity ?? 0) + quantity), current));
    toast.success(t("reordered", { n: known.length }), known.length < order.items.length ? { description: t("reorderSkipped", { n: order.items.length - known.length }) } : undefined);
    router.push("/cart");
  };
  const download = () => {
    const csv = orderCsv(order, [t("barcode"), t("items"), t("qty"), t("unitPrice"), t("lineTotal"), t("total")], [
      [t("orders"), number], [t("customer"), order.customer], [t("email"), order.clientEmail], [t("date"), dateTime(order.createdAt)],
      [t("contactName"), order.delivery?.contactName ?? ""], [t("phone"), order.delivery?.phone ?? ""], [t("address"), order.delivery?.address ?? ""], [t("orderNotes"), order.notes],
    ]);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    Object.assign(document.createElement("a"), { href: url, download: `order-${number}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <article>
      {placed && order.status === "pending" && (
        <div role="status" className="no-print mb-5 flex items-start gap-3 rounded-2xl bg-emerald-100 p-4 text-emerald-900 animate-fade">
          <CircleCheck className="size-6 shrink-0" aria-hidden /><div><p className="font-bold">{t("orderPlacedTitle")}</p><p>{t("orderPlacedBody")}</p></div>
        </div>
      )}
      <header className="mb-5 grid gap-4">
        <div className="flex items-start gap-1">
          <Link href={listUrl} aria-label={t("back")} className="no-print -ms-2 grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-brand-soft hover:text-brand"><ArrowRight className="size-5 ltr:-scale-x-100" /></Link>
          <div className="min-w-0 flex-1 pt-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h1 className="text-2xl font-bold"><bdi>{staff ? order.customer : title}</bdi></h1><StatusBadge status={order.status} /></div>
            <p className="text-muted">{staff && <><bdi>{title}</bdi> · </>}<bdi>{dateTime(order.createdAt)}</bdi></p>
          </div>
          <IconButton label={t("exportCsv")} onClick={download} className="no-print"><Download className="size-5" /></IconButton>
          <IconButton label={t("print")} onClick={() => window.print()} className="no-print"><Printer className="size-5" /></IconButton>
        </div>
        <div className="no-print flex flex-wrap gap-2 empty:hidden">
          {!staff && <Button variant="secondary" disabled={!cart || !byId.size} onClick={reorder}><RotateCcw className="size-4" aria-hidden />{t("reorder")}</Button>}
          <StatusActions order={order} user={user} />
        </div>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_22rem]">
        {/* In one column (phones, paper) the delivery details come before what may be a very long list of items. */}
        <div className="grid gap-5 max-lg:contents">
          {(order.status !== "cancelled" || order.history.length > 0) && (
            <Card className="no-print grid gap-4 max-lg:order-1">
              <h2 className="font-bold">{t("history")}</h2>
              <Progress order={order} />
              {order.status === "cancelled" ? <ChangeLog order={order} /> : staff && order.history.length > 1 && <details><summary className="cursor-pointer text-sm text-muted">{t("changes")}</summary><div className="pt-2"><ChangeLog order={order} /></div></details>}
            </Card>
          )}
          {!staff && order.staffNote && <Card className="border-brand/40! bg-brand-soft! max-lg:order-1"><h2 className="font-bold">{t("messageFrom")}</h2><p className="whitespace-pre-line" dir="auto">{order.staffNote}</p></Card>}
          <div className="max-lg:order-3"><Items order={order} staff={staff} /></div>
        </div>
        <div className="grid gap-5 max-lg:contents">
          {(staff || order.delivery || order.notes) && (
            <Card className="grid gap-3 max-lg:order-2">
              <h2 className="font-bold">{t("deliveryDetails")}</h2>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                {([["email", staff ? order.clientEmail : ""], ["contactName", order.delivery?.contactName], ["phone", order.delivery?.phone], ["address", order.delivery?.address], ["orderNotes", order.notes]] as const)
                  .filter(([, value]) => value).map(([key, value]) => <div key={key} className="contents"><dt className="text-muted">{t(key)}</dt><dd className="min-w-0 break-words whitespace-pre-line"><bdi>{value}</bdi></dd></div>)}
              </dl>
              {staff && <ContactLinks phone={order.delivery?.phone ?? ""} message={title} />}
            </Card>
          )}
          <div className="no-print grid gap-5 max-lg:order-4">
            {user.role === "admin" && <Assign order={order} />}
            {staff && <StaffNote order={order} />}
            <Documents order={order} staff={staff} />
            {!staff && client?.agentId && <Contact agentId={client.agentId} message={title} />}
          </div>
        </div>
      </div>
    </article>
  );
}

function LiveOrder({ id, user }: { id: string; user: Person }) {
  const [order, setOrder] = useState<Order | null | "error" | undefined>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => watchDocument(doc(db, "orders", id), (s) => setOrder(s.exists() ? toOrder(s.id, s.data({ serverTimestamps: "estimate" })) : null),
    // Rules answer "denied" for other people's orders and for ones that don't exist.
    (error) => setOrder(error?.code === "permission-denied" ? null : "error")), [id, attempt]);
  const content = useMemo(() => {
    if (order === undefined) return <SkeletonList />;
    if (order === "error") return <ErrorMessage onRetry={() => { setOrder(undefined); setAttempt((n) => n + 1); }} />;
    return order ? <OrderDetails order={order} user={user} /> : <NotFound />;
  }, [order, user]);
  return content;
}

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  return <Guard roles={["admin", "agent", "client"]}>{(user) => <LiveOrder key={id} id={id} user={user} />}</Guard>;
}
