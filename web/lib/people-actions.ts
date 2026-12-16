import { sendPasswordResetEmail } from "firebase/auth";
import { collection, doc, getDocs, query, serverTimestamp, updateDoc, where, writeBatch } from "firebase/firestore";
import { auth, db } from "./firebase";
import { firebaseConfig } from "./firebase-config";
import { generatePassword } from "./people";
import type { Role } from "./types";

export type PersonInput = { name: string; email: string; phone: string; role: Role; agentId: string | null; contactName: string; address: string; taxId: string };

export class EmailExistsError extends Error {}

const identity = (method: string, body: object) =>
  fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${method}?key=${firebaseConfig.apiKey}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const clientFields = (p: PersonInput) => ({ name: p.name, email: p.email, phone: p.phone, agentId: p.agentId, contactName: p.contactName, address: p.address, taxId: p.taxId });

/** Creates the sign-in and the profile. The REST API is used because the SDK would sign the admin out. Returns the one-time password. */
export async function createPerson(input: PersonInput): Promise<string> {
  const password = generatePassword();
  const response = await identity("signUp", { email: input.email, password, returnSecureToken: true });
  const account = await response.json();
  if (!response.ok) throw account.error?.message === "EMAIL_EXISTS" ? new EmailExistsError() : new Error(account.error?.message);

  const batch = writeBatch(db);
  batch.set(doc(db, "users", account.localId), { name: input.name, email: input.email, phone: input.phone, role: input.role, active: true, createdAt: serverTimestamp() });
  if (input.role === "client") batch.set(doc(db, "clients", account.localId), { ...clientFields(input), likes: [], cart: [], allowedBrands: [], createdAt: serverTimestamp() });
  try {
    await batch.commit();
  } catch (error) {
    // Without a profile the sign-in is useless and would block a retry with the same email.
    await identity("delete", { idToken: account.idToken }).catch(() => {});
    throw error;
  }
  return password;
}

/** Saves edits. When a customer moves to another worker, their open orders move too. */
export async function updatePerson(id: string, input: PersonInput, previousAgentId: string | null) {
  const batch = writeBatch(db);
  batch.update(doc(db, "users", id), { name: input.name, phone: input.phone });
  if (input.role === "client") {
    batch.set(doc(db, "clients", id), clientFields(input), { merge: true });
    if (input.agentId !== previousAgentId) {
      const open = await getDocs(query(collection(db, "orders"), where("clientId", "==", id), where("status", "in", ["pending", "processing", "shipped"])));
      open.forEach((o) => batch.update(o.ref, { agentId: input.agentId, updatedAt: serverTimestamp() }));
    }
  }
  await batch.commit();
}

export const setActive = (id: string, active: boolean) => updateDoc(doc(db, "users", id), { active });

export function sendPasswordLink(email: string, lang: string) {
  auth.languageCode = lang;
  return sendPasswordResetEmail(auth, email);
}
