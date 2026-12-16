"use client";
import { onIdTokenChanged, signOut as firebaseSignOut } from "firebase/auth";
import { arrayRemove, arrayUnion, doc, updateDoc } from "firebase/firestore";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { announce } from "./dom";
import { auth, db } from "./firebase";
import { useT } from "./lang";
import { itemId, setCartQuantity } from "./orders";
import { toClient, toPerson } from "./records";
import { watchDocument } from "./watch";
import type { ClientProfile, Person, Product, StoredItem } from "./types";

type Session = {
  /** "blocked" is signed in but deactivated or without a profile. */
  status: "loading" | "visitor" | "blocked" | "ready" | "error";
  user: Person | null;
  client: ClientProfile | null;
  /** Null until the customer's document has loaded. */
  cart: StoredItem[] | null;
  likes: Set<string>;
  isStaff: boolean;
  /** Edits the newest cart, so quick repeated taps build on each other. */
  updateCart(edit: (cart: StoredItem[]) => StoredItem[]): void;
  setQuantity(product: Product, quantity: number): void;
  addQuantity(product: Product, change: number): void;
  toggleLike(id: string): void;
  signOut(): Promise<void>;
};

const SessionContext = createContext<Session | null>(null);
const NO_LIKES = new Set<string>();

export function SessionProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const [uid, setUid] = useState<string | null | undefined>();
  const [profile, setProfile] = useState<Person | null | "error" | undefined>();
  const [client, setClient] = useState<{ profile: ClientProfile; cart: StoredItem[]; likes: Set<string> } | null>(null);
  const cartRef = useRef<StoredItem[] | null>(null);

  useEffect(() => onIdTokenChanged(auth, (u) => setUid(u?.uid ?? null)), []);

  useEffect(() => {
    setProfile(undefined);
    if (!uid) return;
    return watchDocument(doc(db, "users", uid), (s) => setProfile(s.exists() ? toPerson(s.id, s.data()) : null), () => setProfile("error"));
  }, [uid]);

  const user = typeof profile === "object" ? profile : null;
  const isClient = user?.role === "client" && user.active;

  useEffect(() => {
    setClient(null);
    cartRef.current = null;
    if (!uid || !isClient) return;
    return watchDocument(doc(db, "clients", uid), (s) => {
      const data = s.data();
      if (!data) return;
      cartRef.current = data.cart ?? [];
      setClient({ profile: toClient(s.id, data), cart: data.cart ?? [], likes: new Set(data.likes ?? []) });
    }, () => setProfile("error"));
  }, [uid, isClient]);

  const save = useCallback((fields: Record<string, unknown>) => {
    if (!uid) return;
    updateDoc(doc(db, "clients", uid), fields).catch(() => toast.error(t("actionFailed")));
  }, [uid, t]);

  const updateCart = useCallback((edit: (cart: StoredItem[]) => StoredItem[]) => {
    const before = cartRef.current;
    const cart = before && edit(before);
    if (!cart || cart === before) return;
    cartRef.current = cart;
    // Shown at once: Firestore's own echo can arrive after the next tap, such as "Place order".
    setClient((c) => c && { ...c, cart });
    save({ cart });
  }, [save]);

  const setQuantity = useCallback((product: Product, quantity: number) => {
    updateCart((cart) => setCartQuantity(cart, product, quantity));
    announce(quantity > 0 ? t("inCart", { n: quantity, name: product.name }) : t("removedFromCart", { name: product.name }));
  }, [updateCart, t]);
  const addQuantity = useCallback((product: Product, change: number) => {
    setQuantity(product, (cartRef.current?.find((i) => itemId(i) === product.id)?.quantity ?? 0) + change);
  }, [setQuantity]);

  const likes = client?.likes ?? NO_LIKES;
  const toggleLike = useCallback((id: string) => save({ likes: likes.has(id) ? arrayRemove(id) : arrayUnion(id) }), [likes, save]);

  const value = useMemo<Session>(() => {
    const status =
      uid === undefined ? "loading" : uid === null ? "visitor" : profile === undefined ? "loading" : profile === "error" ? "error" : user?.active ? "ready" : "blocked";
    return {
      status, user: status === "ready" ? user : null, client: client?.profile ?? null, cart: client?.cart ?? null, likes,
      isStaff: status === "ready" && user?.role !== "client",
      updateCart, setQuantity, addQuantity, toggleLike,
      signOut: () => { sessionStorage.removeItem("checkout"); sessionStorage.removeItem("orders-list"); return firebaseSignOut(auth); },
    };
  }, [uid, profile, user, client, likes, updateCart, setQuantity, addQuantity, toggleLike]);

  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession() {
  const session = use(SessionContext);
  if (!session) throw new Error("useSession needs a SessionProvider");
  return session;
}
