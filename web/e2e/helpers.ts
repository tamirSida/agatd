import { expect, type Page } from "@playwright/test";

const ms = (daysAgo: number) => ({ $ms: Date.now() - daysAgo * 86_400_000 });

/** One person per role, plus orders written by v1 and v2. Emails double as logins; the password is "password". */
export const seed = () => ({
  users: {
    boss: { email: "admin@test.co", name: "תמיר מנהל", phone: "054-1111111", role: "admin" },
    dana: { email: "worker@test.co", name: "דנה עובדת", phone: "054-2222222", role: "agent" },
    shop: { email: "shop@test.co", name: "מינימרקט הגליל", phone: "", role: "client" },
    gone: { email: "gone@test.co", name: "חנות סגורה", role: "client", active: false },
  },
  clients: {
    shop: { email: "shop@test.co", name: "מינימרקט הגליל", agentId: "dana", phone: "054-3333333", contactName: "יוסי", address: "הגפן 4, כרמיאל", likes: [], cart: [] },
    gone: { email: "gone@test.co", name: "חנות סגורה", agentId: null, likes: [], cart: [] },
  },
  orders: {
    legacy1order: { clientId: "shop", clientEmail: "shop@test.co", clientName: null, agentId: "dana", status: "completed", notes: "", createdAt: ms(40), updatedAt: ms(38),
      items: [{ barcode: "5021349700180", name: "ויסקי סקוטי היילנד לג'נד", quantity: 12, price: 0, pricelist: " ₪60.00", מחירון: " ₪60.00" }] },
    other2order: { clientId: "elsewhere", clientEmail: "other@test.co", clientName: "לקוח אחר", agentId: null, status: "pending", notes: "", createdAt: ms(1), updatedAt: ms(1),
      items: [{ barcode: "1", name: "מוצר שהוסר", quantity: 1, price: 0, pricelist: null }] },
  },
});

export async function start(page: Page, email?: string, path = "/") {
  await page.goto("/login");
  await page.evaluate((data) => { if (!localStorage.getItem("fake-firestore")) localStorage.setItem("fake-firestore", data); }, JSON.stringify(seed()));
  if (email) await signIn(page, email);
  if (path !== "/" || !email) await page.goto(path);
}

export async function signIn(page: Page, email: string, password = "password") {
  await page.getByLabel("אימייל").fill(email);
  await page.getByLabel("סיסמה", { exact: true }).fill(password);
  await page.getByRole("button", { name: "כניסה" }).click();
  if (password === "password") await page.waitForURL((url) => url.pathname !== "/login");
}

export const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
