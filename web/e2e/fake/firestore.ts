// An in-memory stand-in for the parts of firebase/firestore this app uses, for end-to-end tests (E2E=1).
// Data lives in localStorage, so several tabs of one browser see each other's changes like real listeners do.
// It does not enforce firestore.rules: those have their own tests.
export class Timestamp {
  constructor(public ms: number) {}
  static now = () => new Timestamp(Date.now());
  toDate = () => new Date(this.ms);
}
type Data = Record<string, any>;
type Ref = { collection: string; id: string };
export type Query = { collection: string; filters: ((d: Data) => boolean)[]; order?: [string, number]; max?: number };
type Op = { op: "time" } | { op: "union" | "remove"; values: any[] };

const KEY = "fake-firestore";
const listeners = new Set<() => void>();
const load = (): Record<string, Record<string, Data>> => JSON.parse(localStorage.getItem(KEY) ?? "{}", (_, v) => (v && typeof v === "object" && "$ms" in v ? new Timestamp(v.$ms) : v));
const encode = (v: any): any => (v instanceof Timestamp ? { $ms: v.ms } : Array.isArray(v) ? v.map(encode) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)])) : v);
function change(edit: (db: ReturnType<typeof load>) => void) {
  const db = load();
  edit(db);
  localStorage.setItem(KEY, JSON.stringify(encode(db)));
  // Later than the current event, as with the real SDK, so code can't rely on an instant echo.
  setTimeout(() => listeners.forEach((l) => l()), 20);
}
if (typeof window !== "undefined") window.addEventListener("storage", (e) => e.key === KEY && listeners.forEach((l) => l()));

const isOp = (v: any): v is Op => !!v && typeof v === "object" && "op" in v;
const same = (a: any, b: any) => JSON.stringify(encode(a)) === JSON.stringify(encode(b));
function resolve(value: any, old: any): any {
  if (!isOp(value)) return value;
  if (value.op === "time") return Timestamp.now();
  const list: any[] = old ?? [];
  return value.op === "union" ? [...list, ...value.values.filter((v) => !list.some((x) => same(x, v)))] : list.filter((x) => !value.values.some((v) => same(x, v)));
}
const apply = (old: Data, fields: Data, merge: boolean): Data => {
  const next = merge ? { ...old } : {};
  for (const [k, v] of Object.entries(fields)) next[k] = merge && v && v.constructor === Object && !isOp(v) && k === "urls" ? { ...old[k], ...v } : resolve(v, old[k]);
  return next;
};
const write = (ref: Ref, fields: Data, merge: boolean) => (db: ReturnType<typeof load>) => {
  (db[ref.collection] ??= {})[ref.id] = apply(db[ref.collection]?.[ref.id] ?? {}, fields, merge);
};

export const getFirestore = () => ({});
export const serverTimestamp = (): Op => ({ op: "time" });
export const arrayUnion = (...values: any[]): Op => ({ op: "union", values });
export const arrayRemove = (...values: any[]): Op => ({ op: "remove", values });
export const collection = (_: unknown, name: string): Query => ({ collection: name, filters: [] });
export const doc = (parent: any, name?: string, id?: string): Ref => ({ collection: parent.filters ? parent.collection : name!, id: id ?? Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12) });
export const where = (field: string, op: "==" | "in", value: any) => ({ filter: (d: Data) => (op === "==" ? (d[field] ?? null) === value : value.includes(d[field])) });
export const orderBy = (field: string, direction: "asc" | "desc" = "asc") => ({ order: [field, direction === "desc" ? -1 : 1] as [string, number] });
export const limit = (max: number) => ({ max });
export const query = (base: Query, ...parts: any[]): Query => parts.reduce((q, p) => ({ ...q, ...(p.filter ? { filters: [...q.filters, p.filter] } : p) }), base);

const snapshot = (ref: Ref) => { const data = load()[ref.collection]?.[ref.id]; return { id: ref.id, ref, exists: () => !!data, data: () => data, metadata: { fromCache: false } }; };
function run(q: Query) {
  let rows = Object.entries(load()[q.collection] ?? {}).filter(([, d]) => q.filters.every((f) => f(d)));
  if (q.order) { const [field, direction] = q.order; rows.sort(([, a], [, b]) => ((a[field]?.ms ?? 0) - (b[field]?.ms ?? 0)) * direction); }
  if (q.max) rows = rows.slice(0, q.max);
  const docs = rows.map(([id]) => snapshot({ collection: q.collection, id }));
  return { docs, empty: !docs.length, metadata: { fromCache: false }, forEach: (f: (d: any) => void) => docs.forEach(f) };
}
export function onSnapshot(target: any, _options: object, next: (s: any) => void) {
  let last = "";
  const emit = () => {
    // As the real SDK does without a connection: a "missing" answer from an empty cache.
    if (localStorage.getItem("fake-unreachable")) return next({ exists: () => false, empty: true, docs: [], metadata: { fromCache: true } });
    const result = target.filters ? run(target) : snapshot(target);
    const state = JSON.stringify(encode(target.filters ? (result as any).docs.map((d: any) => [d.id, d.data()]) : [(result as any).data()]));
    if (state !== last) { last = state; next(result); }
  };
  listeners.add(emit);
  setTimeout(emit, 30);
  return () => { listeners.delete(emit); };
}
export const getDocs = async (q: Query) => run(q);
export const updateDoc = async (ref: Ref, fields: Data) => change(write(ref, fields, true));
export const setDoc = async (ref: Ref, fields: Data, options?: { merge?: boolean }) => change(write(ref, fields, !!options?.merge));
export function writeBatch(_?: unknown) {
  const writes: ReturnType<typeof write>[] = [];
  return {
    set: (ref: Ref, fields: Data, options?: { merge?: boolean }) => void writes.push(write(ref, fields, !!options?.merge)),
    update: (ref: Ref, fields: Data) => void writes.push(write(ref, fields, true)),
    commit: async () => change((db) => writes.forEach((w) => w(db))),
  };
}
export async function runTransaction(_: unknown, body: (tx: any) => Promise<any>) {
  const batch = writeBatch();
  const result = await body({ get: async (ref: Ref) => snapshot(ref), ...batch });
  await batch.commit();
  return result;
}
