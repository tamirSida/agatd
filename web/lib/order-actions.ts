import { arrayUnion, collection, doc, runTransaction, serverTimestamp, Timestamp, updateDoc, writeBatch } from "firebase/firestore";
import { apiFetch, db } from "./firebase";
import { nextStatuses, toCartItem, type CartLine } from "./orders";
import type { ClientProfile, Delivery, Order, OrderStatus, Person } from "./types";

/** Creates the order and empties the cart in one atomic write. Returns the order id. */
export async function placeOrder(user: Person, client: ClientProfile, lines: CartLine[], delivery: Delivery, notes: string): Promise<string> {
  const order = doc(collection(db, "orders"));
  const batch = writeBatch(db);
  batch.set(order, {
    clientId: user.id, clientEmail: user.email, clientName: client.name, agentId: client.agentId,
    items: lines.flatMap((l) => (l.product ? [toCartItem(l.product, l.quantity)] : [])),
    notes: notes.trim(), delivery, status: "pending",
    history: [{ status: "pending", at: Timestamp.now(), by: client.name }],
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, "clients", user.id), { cart: [], lastOrderId: order.id, lastOrderDate: serverTimestamp(), ...delivery });
  await batch.commit();
  return order.id;
}

export class OrderChangedError extends Error {}

/** Moves the order on, unless someone else changed its status since this page loaded. */
export function changeStatus(order: Order, status: OrderStatus, user: Person) {
  return runTransaction(db, async (tx) => {
    const ref = doc(db, "orders", order.id);
    const current = (await tx.get(ref)).data()?.status;
    if (current !== order.status || !nextStatuses(order.status, user.role).includes(status)) throw new OrderChangedError();
    tx.update(ref, { status, updatedAt: serverTimestamp(), history: arrayUnion({ status, at: Timestamp.now(), by: user.name }) });
  });
}

const update = (order: Order, fields: Record<string, unknown>) => updateDoc(doc(db, "orders", order.id), { ...fields, updatedAt: serverTimestamp() });
export const saveStaffNote = (order: Order, staffNote: string) => update(order, { staffNote: staffNote.trim() });
export const assignOrder = (order: Order, agentId: string | null) => update(order, { agentId });

export const DOCUMENT_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export const MAX_DOCUMENT_BYTES = 4_000_000;

export async function attachDocument(order: Order, file: File) {
  const response = await apiFetch(`/api/orders/${order.id}/documents`, { method: "POST", body: file, headers: { "Content-Type": file.type } });
  const { pathname } = await response.json();
  await update(order, { documents: arrayUnion({ name: file.name.slice(0, 120), pathname, size: file.size }) });
}

export async function openDocument(order: Order, pathname: string) {
  // Opened before the download so the browser doesn't treat it as a pop-up.
  const tab = window.open("", "_blank");
  try {
    const response = await apiFetch(`/api/orders/${order.id}/documents?path=${encodeURIComponent(pathname)}`);
    const url = URL.createObjectURL(await response.blob());
    if (tab) tab.location.href = url;
    else window.location.href = url;
  } catch (error) {
    tab?.close();
    throw error;
  }
}
