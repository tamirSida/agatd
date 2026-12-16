import { doc, setDoc } from "firebase/firestore";
import { apiFetch, db } from "./firebase";

/** Shrinks a photo in the browser so phone pictures upload quickly. Transparent areas become white. */
export async function shrinkImage(file: File, maxSide: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  const context = canvas.getContext("2d")!;
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))), "image/jpeg", 0.88));
}

/** Uploads a product's image and points the catalog at it. Call refreshCatalog() when done. */
export async function uploadProductImage(productId: string, file: File): Promise<string> {
  const response = await apiFetch(`/api/upload?product=${productId}`, { method: "POST", body: await shrinkImage(file, 1200) });
  const { url } = await response.json();
  await setDoc(doc(db, "catalog", "images"), { urls: { [productId]: url } }, { merge: true });
  return url;
}

export const refreshCatalog = () => apiFetch("/api/upload", { method: "PUT" });
