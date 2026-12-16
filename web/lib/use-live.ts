"use client";
import { collection, limit, orderBy, query, where, type Query } from "firebase/firestore";
import { useCallback, useEffect, useRef, useState } from "react";
import { db } from "./firebase";
import { toOrder } from "./orders";
import { toClient, toPerson } from "./records";
import { watchQuery } from "./watch";
import type { ClientProfile, Order, OrderStatus, Person } from "./types";

export type Live<T> = { status: "loading" | "ready" | "error"; data: T[]; /** The server has confirmed the list; before that it can be a partial one from the cache. */ synced: boolean; retry(): void };

/**
 * Subscribes to a query. `key` identifies it; pass null to wait. While a query with the same `scope` is loading,
 * for example a longer page of the same list, the previous rows stay.
 */
export function useLive<T>(key: string | null, build: () => Query, map: (id: string, data: any) => T, scope = key): Live<T> {
  const [state, setState] = useState<{ scope: string | null; status: Live<T>["status"]; data: T[]; synced: boolean }>({ scope: null, status: "loading", data: [], synced: false });
  const [attempt, setAttempt] = useState(0);
  const latest = useRef({ build, map });
  latest.current = { build, map };
  useEffect(() => {
    if (key === null) return;
    return watchQuery(latest.current.build(), (s) => setState({ scope, status: "ready", synced: !s.metadata.fromCache, data: s.docs.map((d) => latest.current.map(d.id, d.data({ serverTimestamps: "estimate" }))) }), (error) => {
      if (error) console.error(error);
      setState({ scope, status: "error", data: [], synced: false });
    });
  }, [key, attempt]);
  const retry = useCallback(() => { setState({ scope: null, status: "loading", data: [], synced: false }); setAttempt((n) => n + 1); }, []);
  const current = key !== null && state.scope === scope;
  return { status: current ? state.status : "loading", data: current ? state.data : [], synced: current && state.synced, retry };
}

/** Orders visible to this person, newest first. */
export function useOrders(user: Person | null, statuses: OrderStatus[], max: number) {
  const scope = user && `${user.id}|${user.role}|${statuses}`;
  return useLive<Order>(scope && `${scope}|${max}`, () => {
    const mine = user!.role === "admin" ? [] : [where(user!.role === "agent" ? "agentId" : "clientId", "==", user!.id)];
    return query(collection(db, "orders"), ...mine, where("status", "in", statuses), orderBy("createdAt", "desc"), limit(max));
  }, toOrder, scope);
}

export const usePeople = (enabled: boolean) => useLive<Person>(enabled ? "people" : null, () => query(collection(db, "users")), toPerson);

/** Colleagues who can be assigned to a customer or an order. */
export const useStaff = (enabled: boolean) => useLive<Person>(enabled ? "staff" : null, () => query(collection(db, "users"), where("role", "in", ["admin", "agent"])), toPerson);

/** All customers for an admin; the assigned ones for a worker. */
export const useClients = (user: Person | null) =>
  useLive<ClientProfile>(user && user.role !== "client" ? `${user.id}|${user.role}` : null,
    () => query(collection(db, "clients"), ...(user!.role === "agent" ? [where("agentId", "==", user!.id)] : [])), toClient);
