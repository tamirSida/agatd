// Sign-in for end-to-end tests: any account in the fake database, with the password "password". Per tab.
type User = { uid: string; email: string; getIdToken(): Promise<string> };
const listeners = new Set<(u: User | null) => void>();
const make = (uid: string, email: string): User => ({ uid, email, getIdToken: async () => `fake.${uid}` });
const restore = () => { const s = typeof window === "undefined" ? null : sessionStorage.getItem("fake-user"); return s ? make(...(JSON.parse(s) as [string, string])) : null; };
const state: { currentUser: User | null; languageCode: string | null } = { currentUser: restore(), languageCode: null };
const set = (u: User | null) => {
  state.currentUser = u;
  if (u) sessionStorage.setItem("fake-user", JSON.stringify([u.uid, u.email])); else sessionStorage.removeItem("fake-user");
  listeners.forEach((l) => l(u));
};
export const getAuth = () => state;
export const onIdTokenChanged = (_: unknown, l: (u: User | null) => void) => { listeners.add(l); setTimeout(() => l(state.currentUser), 20); return () => { listeners.delete(l); }; };
export async function signInWithEmailAndPassword(_: unknown, email: string, password: string) {
  const users = JSON.parse(localStorage.getItem("fake-firestore") ?? "{}").users ?? {};
  const found = Object.entries<any>(users).find(([, u]) => u.email === email);
  if (!found || password !== "password") throw Object.assign(new Error(), { code: "auth/invalid-credential" });
  set(make(found[0], email));
}
export const signOut = async () => set(null);
export const sendPasswordResetEmail = async () => {};
export const EmailAuthProvider = { credential: (_: string, password: string) => password };
export const reauthenticateWithCredential = async (_: unknown, password: string) => { if (password !== "password") throw Object.assign(new Error(), { code: "auth/wrong-password" }); };
export const updatePassword = async () => {};
