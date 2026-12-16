import { getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { firebaseConfig } from "./firebase-config";

const app = getApps()[0] ?? initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

/** The message for a failed upload. */
export const uploadErrorKey = (error: unknown) => ((error as Error).message === "503" ? "storageUnavailable" : "actionFailed");

/** fetch() to our own API as the signed-in user. Fails with the HTTP status as its message. */
export async function apiFetch(url: string, init: RequestInit = {}) {
  const token = await auth.currentUser?.getIdToken();
  const response = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error(`${response.status}`);
  return response;
}
