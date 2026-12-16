import "server-only";
import { firebaseConfig } from "../firebase-config";
import type { Role } from "../types";

const BASE = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents`;

type Value = { stringValue?: string; booleanValue?: boolean; nullValue?: null; mapValue?: { fields?: Fields }; arrayValue?: { values?: Value[] } };
type Fields = Record<string, Value>;

const read = (v: Value): unknown => {
  if (v.mapValue) return decode(v.mapValue.fields);
  if (v.arrayValue) return (v.arrayValue.values ?? []).map(read);
  return v.stringValue ?? v.booleanValue ?? null;
};
const decode = (fields: Fields = {}): Record<string, unknown> => Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, read(v)]));

/** Reads one document as the caller, so Firestore verifies the token and applies the rules. Null when missing or not allowed. */
export async function getDocument(path: string, token?: string, init: RequestInit = { cache: "no-store" }) {
  const response = await fetch(`${BASE}/${path}`, { ...init, headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if ([400, 401, 403, 404].includes(response.status)) return null;
  if (!response.ok) throw new Error(`Firestore ${response.status}`);
  return decode((await response.json()).fields);
}

export type Caller = { token: string; uid: string; role: Role };

/** Identifies the caller. The decoded uid is only trusted once Firestore has accepted the same token for that user's document. */
export async function getCaller(request: Request): Promise<Caller | null> {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return null;
  let uid: unknown;
  try {
    uid = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString()).sub;
  } catch {
    return null;
  }
  if (typeof uid !== "string" || !/^[\w-]+$/.test(uid)) return null;
  const user = await getDocument(`users/${uid}`, token);
  return user && user.active !== false ? { token, uid, role: user.role as Role } : null;
}
