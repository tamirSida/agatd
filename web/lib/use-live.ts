"use client";
import { collection, limit, onSnapshot, orderBy, query, where, type Query } from "firebase/firestore";
import { useCallback, useEffect, useRef, useState } from "react";
import { db } from "./firebase";
import { toOrder } from "./orders";
import { toClient, toPerson } from "./records";
import type { ClientProfile, Order, OrderStatus, Person } from "./types";

export type Live<T> = { status: "loading" | "ready" | "error"; data: T[]; retry(): void };

/** Subscribes to a query. `key` identifies it; pass null to wait. */
export function useLive<T>(key: string | null, build: () => Query, map: (id: string, data: any) => T): Live<T> {
  const [state, setState] = useState<{ key: string | null; status: Live<T>["status"]; data: T[] }>({ key: null, status: "loading", data: [] });
  const [attempt, setAttempt] = useState(0);
  const latest = useRef({ build, map });
  latest.current = { build, map };
  useEffect(() => {
    if (key === null) return;
    return onSnapshot(latest.current.build(), (s) => setState({ key, status: "ready", data: s.docs.map((d) => latest.current.map(d.id, d.data({ serverTimestamps: "estimate" }))) }), (error) => {
      console.error(error);
      setState({ key, status: "error", data: [] });
    });
  }, [key, attempt]);
  const retry = useCallback(() => { setState({ key: null, status: "loading", data: [] }); setAttempt((n) => n + 1); }, []);
  return { status: state.key === key && key !== null ? state.status : "loading", data: state.key === key ? state.data : [], retry };
}

export const OPEN: OrderStatus[] = ["pending", "processing", "shipped"];
export const CLOSED: OrderStatus[] = ["completed", "cancelled"];

/** Orders visible to this person, newest first. */
export function useOrders(user: Person | null, statuses: OrderStatus[], max: number) {
  return useLive<Order>(user && `${user.id}|${user.role}|${statuses}|${max}`, () => {
    const scope = user!.role === "admin" ? [] : [where(user!.role === "agent" ? "agentId" : "clientId", "==", user!.id)];
    return query(collection(db, "orders"), ...scope, where("status", "in", statuses), orderBy("createdAt", "desc"), limit(max));
  }, toOrder);
}

export const usePeople = (enabled: boolean) => useLive<Person>(enabled ? "people" : null, () => query(collection(db, "users")), toPerson);

/** All customers for an admin; the assigned ones for a worker. */
export const useClients = (user: Person | null) =>
  useLive<ClientProfile>(user && user.role !== "client" ? `${user.id}|${user.role}` : null,
    () => query(collection(db, "clients"), ...(user!.role === "agent" ? [where("agentId", "==", user!.id)] : [])), toClient);
