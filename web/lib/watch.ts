import { onSnapshot, type DocumentReference, type DocumentSnapshot, type FirestoreError, type Query, type QuerySnapshot } from "firebase/firestore";

/**
 * Live listeners that tell "it isn't there" from "we can't reach the server". When offline, Firestore reports a missing
 * document or an empty list from its empty cache; here that counts as a failure, and the real answer follows on reconnect.
 */
export function watchDocument(ref: DocumentReference, next: (s: DocumentSnapshot) => void, fail: (error?: FirestoreError) => void) {
  return onSnapshot(ref, { includeMetadataChanges: true }, (s) => (s.metadata.fromCache && !s.exists() ? fail() : next(s)), fail);
}

export function watchQuery(query: Query, next: (s: QuerySnapshot) => void, fail: (error?: FirestoreError) => void) {
  return onSnapshot(query, { includeMetadataChanges: true }, (s) => (s.metadata.fromCache && s.empty ? fail() : next(s)), fail);
}
