"use client";
import { onIdTokenChanged, signOut as firebaseSignOut } from "firebase/auth";
import { arrayRemove, arrayUnion, doc, onSnapshot, updateDoc } from "firebase/firestore";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { auth, db } from "./firebase";
import { useT } from "./lang";
import { setCartQuantity } from "./orders";
import { toClient, toPerson } from "./records";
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
  setQuantity(product: Product, quantity: number): void;
  replaceCart(cart: StoredItem[]): void;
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
  // The newest cart, so quick repeated taps build on each other instead of on the last render.
  const cartRef = useRef<StoredItem[] | null>(null);

  useEffect(() => onIdTokenChanged(auth, (u) => setUid(u?.uid ?? null)), []);

  useEffect(() => {
    setProfile(undefined);
    if (!uid) return;
    return onSnapshot(doc(db, "users", uid), (s) => setProfile(s.exists() ? toPerson(s.id, s.data()) : null), () => setProfile("error"));
  }, [uid]);

  const user = typeof profile === "object" ? profile : null;
  const isClient = user?.role === "client" && user.active;

  useEffect(() => {
    setClient(null);
    cartRef.current = null;
    if (!uid || !isClient) return;
    return onSnapshot(doc(db, "clients", uid), (s) => {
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

  const replaceCart = useCallback((cart: StoredItem[]) => {
    cartRef.current = cart;
    save({ cart });
  }, [save]);

  const setQuantity = useCallback((product: Product, quantity: number) => {
    if (cartRef.current) replaceCart(setCartQuantity(cartRef.current, product, quantity));
  }, [replaceCart]);

  const likes = client?.likes ?? NO_LIKES;
  const toggleLike = useCallback((id: string) => save({ likes: likes.has(id) ? arrayRemove(id) : arrayUnion(id) }), [likes, save]);

  const value = useMemo<Session>(() => {
    const status =
      uid === undefined ? "loading" : uid === null ? "visitor" : profile === undefined ? "loading" : profile === "error" ? "error" : user?.active ? "ready" : "blocked";
    return {
      status, user: status === "ready" ? user : null, client: client?.profile ?? null, cart: client?.cart ?? null, likes,
      isStaff: status === "ready" && user?.role !== "client",
      setQuantity, replaceCart, toggleLike, signOut: () => firebaseSignOut(auth),
    };
  }, [uid, profile, user, client, likes, setQuantity, replaceCart, toggleLike]);

  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession() {
  const session = use(SessionContext);
  if (!session) throw new Error("useSession needs a SessionProvider");
  return session;
}
