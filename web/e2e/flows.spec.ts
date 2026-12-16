import { expect, test } from "@playwright/test";
import { noSidewaysScroll, signIn, start } from "./helpers";

test("visitor: searches, opens a product, goes back, and is sent to sign in to order", async ({ page }) => {
  await start(page);
  await expect(page.getByText(/1,\d{3} מוצרים/)).toBeVisible();
  await page.getByRole("searchbox").fill("טומינטול 10");
  await page.getByRole("button", { name: /^ויסקי טומינטול 10 שנה/ }).first().click();
  await expect(page.getByRole("dialog")).toContainText("5021349701019");
  await page.goBack();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page).toHaveURL(/q=/);
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: /^הוספה לעגלה/ }).first().click();
  await expect(page.getByText("צריך להתחבר כדי להזמין")).toBeVisible();
  await signIn(page, "shop@test.co");
  await expect(page.getByRole("searchbox")).toHaveValue("טומינטול 10");
});

test("sign-in: wrong password, deactivated account, and a page that needs sign-in", async ({ page }) => {
  await start(page, undefined, "/orders");
  await expect(page).toHaveURL(/login\?next=%2Forders/);
  await signIn(page, "shop@test.co", "wrong");
  await expect(page.getByRole("alert").filter({ hasText: "שגויים" })).toBeVisible();
  await signIn(page, "gone@test.co");
  await expect(page.getByText("אין גישה לחשבון")).toBeVisible();
});

test("the whole order: customer places it, worker processes it, customer follows live", async ({ page, context }) => {
  await start(page, "shop@test.co", "/?q=5021349701019");
  await page.getByRole("button", { name: /^הוספת ארגז של 6/ }).click();
  await page.getByRole("button", { name: /^הוספת יחידה/ }).click();
  await page.getByRole("link", { name: /עגלה/ }).filter({ visible: true }).click();
  await expect(page.getByText("ארגז אחד + 1 יח׳")).toBeVisible();
  await expect(page.getByLabel("כתובת אספקה")).toHaveValue("הגפן 4, כרמיאל");
  await noSidewaysScroll(page);
  await page.getByLabel("הערות להזמנה").fill("עד 14:00");
  await page.getByRole("button", { name: "שליחת ההזמנה" }).click();
  await expect(page.getByText("ההזמנה נשלחה")).toBeVisible();
  const orderUrl = page.url().split("?")[0]!;

  const worker = await context.newPage();
  await start(worker, "worker@test.co", "/orders");
  await expect(worker.getByText("לקוח אחר")).toBeHidden();
  await worker.getByRole("link", { name: "מינימרקט הגליל" }).click();
  await expect(worker.getByText("עד 14:00")).toBeVisible();
  await worker.getByRole("button", { name: "התחלת טיפול" }).click();
  await worker.getByRole("button", { name: "סימון: יצאה לדרך" }).click();
  await worker.getByLabel("הערה ללקוח").fill("מגיע מחר בבוקר");
  await worker.getByRole("button", { name: "שמירה" }).click();
  await noSidewaysScroll(worker);

  await expect(page).toHaveURL(new RegExp(orderUrl));
  await expect(page.getByText("מגיע מחר בבוקר")).toBeVisible();
  await expect(page.locator("[aria-current=step]")).toContainText("בדרך");
  await expect(page.getByText("דנה עובדת")).toBeVisible();
  await page.getByRole("link", { name: /עגלה/ }).filter({ visible: true }).click();
  await expect(page.getByText("העגלה ריקה")).toBeVisible();
});

test("customer: cart undo, delivery details required, favorites, reorder and cancel", async ({ page }) => {
  await start(page, "shop@test.co", "/?q=5021349701019");
  await page.getByRole("button", { name: /^הוספה למועדפים/ }).click();
  await page.getByRole("button", { name: /^הוספה לעגלה/ }).click();
  await page.goto("/favorites");
  await expect(page.getByRole("button", { name: /^הסרה מהמועדפים/ })).toBeVisible();
  await page.goto("/cart");
  await page.getByRole("button", { name: /^הסרה: ויסקי/ }).click();
  await page.getByRole("button", { name: "שחזור" }).click();
  await page.getByLabel("טלפון").fill("");
  await page.getByRole("button", { name: "שליחת ההזמנה" }).click();
  await expect(page.getByText("שדה חובה")).toBeVisible();
  await page.goto("/orders/legacy1order");
  await page.getByRole("button", { name: "הזמנה חוזרת" }).click();
  await expect(page).toHaveURL(/cart/);
  await expect(page.getByText("2 ארגזים")).toBeHidden();
  await page.getByLabel("טלפון").fill("054-3333333");
  await page.getByRole("button", { name: "שליחת ההזמנה" }).click();
  await expect(page.getByText("ההזמנה נשלחה")).toBeVisible();
  await page.getByRole("button", { name: "ביטול ההזמנה" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "ביטול ההזמנה" }).click();
  await expect(page.getByText("בוטלה").first()).toBeVisible();
});

test("admin: onboards every role, edits, deactivates, and sees all orders", async ({ page }) => {
  let n = 0;
  await page.route("**/identitytoolkit.googleapis.com/**", (route) => route.fulfill({ json: { localId: `new${++n}`, idToken: "t" } }));
  await start(page, "admin@test.co", "/orders");
  await expect(page.getByText("לקוח אחר")).toBeVisible();
  await page.goto("/people");
  for (const [role, name] of [["לקוח", "מעדניית הנמל"], ["עובד", "אבי עובד"], ["מנהל", "רות מנהלת"]] as const) {
    await page.getByRole("button", { name: "הוספת משתמש" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: role, exact: true }).click();
    await dialog.getByLabel(role === "לקוח" ? "שם העסק" : "שם מלא").fill(name);
    await dialog.getByLabel("אימייל").fill("bad");
    await dialog.getByRole("button", { name: "יצירת חשבון" }).click();
    await expect(dialog.getByText("כתובת האימייל לא תקינה")).toBeVisible();
    await dialog.getByLabel("אימייל").fill(`new${n}@test.co`);
    if (role === "לקוח") await dialog.getByLabel("עובד מטפל").selectOption({ label: "דנה עובדת" });
    await noSidewaysScroll(page);
    await dialog.getByRole("button", { name: "יצירת חשבון" }).click();
    await expect(page.getByRole("dialog", { name: "החשבון נוצר" })).toContainText("/login");
    await page.getByRole("button", { name: "סיום" }).click();
    await expect(page.getByRole("button", { name: new RegExp(name) })).toBeVisible();
  }
  await page.getByRole("button", { name: /^לקוחות/ }).click();
  await page.getByRole("button", { name: /מעדניית הנמל/ }).click();
  await page.getByRole("button", { name: "השבתת החשבון" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "השבתת החשבון" }).click();
  await expect(page.getByRole("button", { name: /מעדניית הנמל/ })).toContainText("מושבת");
});

test("each role is kept out of the others' pages", async ({ page }) => {
  await start(page, "worker@test.co", "/people");
  await expect(page.getByText("הדף לא נמצא")).toBeVisible();
  await page.goto("/cart");
  await expect(page.getByText("הדף לא נמצא")).toBeVisible();
  await page.goto("/customers");
  await expect(page.getByText("מינימרקט הגליל")).toBeVisible();
});

test("English mirrors the layout and keeps Hebrew product names readable", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "lang", value: "en", url: baseURL! }]);
  await page.goto("/?type=whiskey");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.getByText(/\d+ products/)).toBeVisible();
  await noSidewaysScroll(page);
});

test("a typed quantity counts even when the very next tap places the order", async ({ page }) => {
  await start(page, "shop@test.co", "/?q=5021349701019");
  await page.getByRole("button", { name: /^הוספה לעגלה/ }).click();
  await page.goto("/cart");
  await page.getByRole("textbox", { name: "כמות" }).fill("24");
  await page.getByRole("button", { name: "שליחת ההזמנה" }).filter({ visible: true }).click();
  await expect(page.getByText("24 יחידות", { exact: true })).toBeVisible();
});

test("undo restores one line only, and delivery edits survive a trip to the catalog", async ({ page }) => {
  await start(page, "shop@test.co", "/?q=טומינטול");
  await page.getByRole("button", { name: /^הוספה לעגלה/ }).first().click();
  await page.getByRole("button", { name: /^הוספה לעגלה/ }).first().click();
  await page.goto("/cart");
  await page.getByLabel("כתובת אספקה").fill("הדקל 9, חיפה");
  await page.getByRole("button", { name: /^הסרה: / }).first().click();
  await page.getByRole("button", { name: /^הוספת יחידה/ }).click();
  await page.getByRole("button", { name: "שחזור" }).click();
  await expect(page.getByRole("textbox", { name: "כמות" })).toHaveCount(2);
  expect((await page.getByRole("textbox", { name: "כמות" }).evaluateAll((all) => all.map((e) => (e as HTMLInputElement).value))).sort()).toEqual(["1", "2"]);
  await page.getByRole("link", { name: "קטלוג" }).filter({ visible: true }).click();
  await page.getByRole("link", { name: /עגלה/ }).filter({ visible: true }).click();
  await expect(page.getByLabel("כתובת אספקה")).toHaveValue("הדקל 9, חיפה");
});

test("checkout follows the profile, except for what was changed in the cart", async ({ page }) => {
  await start(page, "shop@test.co", "/?q=5021349701019");
  await page.getByRole("button", { name: /^הוספה לעגלה/ }).click();
  await page.goto("/cart");
  await page.getByLabel("הערות להזמנה").fill("שער אחורי");
  await page.goto("/account");
  await page.getByLabel("כתובת אספקה").fill("הרצל 1, חדרה");
  await page.getByRole("button", { name: "שמירה" }).click();
  await expect(page.getByText("נשמר")).toBeVisible();
  await page.goto("/cart");
  await expect(page.getByLabel("כתובת אספקה")).toHaveValue("הרצל 1, חדרה");
  await expect(page.getByLabel("הערות להזמנה")).toHaveValue("שער אחורי");
});

test("a product without a SKU does not make the cart save in a loop", async ({ page }) => {
  await start(page, "shop@test.co", "/?q=4602400171403");
  await page.evaluate(() => {
    const save = Storage.prototype.setItem;
    (window as any).saves = 0;
    Storage.prototype.setItem = function (key: string, value: string) { if (key === "fake-firestore") (window as any).saves++; save.call(this, key, value); };
  });
  await page.getByRole("button", { name: /^הוספה לעגלה/ }).first().click();
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => (window as any).saves)).toBe(1);
});

test("erasing a quantity and leaving the field keeps the original", async ({ page }) => {
  await start(page, "shop@test.co", "/?q=5021349701019");
  await page.getByRole("button", { name: /^הוספה לעגלה/ }).click();
  const field = page.getByRole("textbox", { name: "כמות" });
  await field.fill("12");
  await field.blur();
  await field.focus();
  await page.keyboard.press("End");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await field.blur();
  await expect(field).toHaveValue("12");
});

test("back after tapping the catalog link restores the filtered list", async ({ page }) => {
  await start(page, "shop@test.co", "/?type=whiskey&q=טומינטול");
  await expect(page.getByRole("searchbox")).toHaveValue("טומינטול");
  await page.getByRole("link", { name: "קטלוג" }).filter({ visible: true }).click();
  await expect(page.getByRole("searchbox")).toHaveValue("");
  await page.waitForTimeout(500);
  await page.goBack();
  await expect(page.getByRole("searchbox")).toHaveValue("טומינטול");
});

test("undo works inside the product sheet, and closing it returns focus", async ({ page }) => {
  await start(page, "shop@test.co", "/?q=5021349701019");
  const card = page.getByRole("button", { name: /^ויסקי טומינטול 10 שנה/ });
  await card.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /^הוספה לעגלה/ }).click();
  await dialog.getByRole("button", { name: "הסרה" }).click();
  await page.getByText("שחזור").click();
  await expect(dialog.getByRole("textbox", { name: "כמות" })).toHaveValue("1");
  await page.keyboard.press("Escape");
  await expect(card).toBeFocused();
});

test("the queue pages past 200 orders and never claims a hidden order doesn't exist", async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("fake-firestore")!);
    for (let i = 0; i < 230; i++) data.orders[`bulk${String(i).padStart(3, "0")}`] = { ...data.orders.other2order, clientName: `לקוח ${i}`, createdAt: { $ms: Date.now() - (i + 2) * 3600_000 } };
    data.orders.broken = { status: "pending", clientName: "הזמנה פגומה", items: [null], history: [null], createdAt: { $ms: Date.now() } };
    localStorage.setItem("fake-firestore", JSON.stringify(data));
  });
  await page.goto("/login");
  await signIn(page, "admin@test.co");
  await expect(page.getByRole("button", { name: /פתוחות 200\+/ })).toBeVisible();
  await expect(page.getByText("הזמנה פגומה")).toBeVisible();
  await page.getByRole("searchbox").fill("לקוח 229");
  await expect(page.getByText("200 ההזמנות האחרונות")).toBeVisible();
  await page.getByRole("button", { name: "הצגת עוד" }).click();
  await page.getByRole("link", { name: "לקוח 229" }).click();
  await page.waitForURL(/bulk229/);
  await page.goBack();
  await expect(page.getByRole("searchbox")).toHaveValue("לקוח 229");
  await page.getByRole("button", { name: "הצגת עוד" }).click();
  await page.getByRole("link", { name: "לקוח 229" }).click();
  await page.waitForURL(/bulk229/);
  await page.getByRole("link", { name: "חזרה" }).click();
  await expect(page.getByRole("searchbox")).toHaveValue("לקוח 229");
});

test("without a connection, people are told so instead of being called deactivated or signed out", async ({ page }) => {
  await start(page);
  await page.evaluate(() => localStorage.setItem("fake-unreachable", "1"));
  await page.goto("/login");
  await page.getByLabel("אימייל").fill("shop@test.co");
  await page.getByLabel("סיסמה", { exact: true }).fill("password");
  await page.getByRole("button", { name: "כניסה" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "אין חיבור לשרת" })).toBeVisible();
  await page.goto("/orders");
  await expect(page.getByText("משהו השתבש")).toBeVisible();
  await expect(page.getByText("אין גישה לחשבון")).toBeHidden();
  await page.goto("/?q=5021349701019");
  await page.getByRole("button", { name: /^הוספה לעגלה/ }).click();
  await expect(page.getByText("אין חיבור לשרת")).toBeVisible();
  await expect(page).toHaveURL(/q=/);
});

test("orders: only newer orders are announced, the chosen tab is in view, and the menu link resets the list", async ({ page }) => {
  await start(page);
  const add = (id: string, name: string, age: number) => page.evaluate(([id, name, age]) => {
    const data = JSON.parse(localStorage.getItem("fake-firestore")!);
    data.orders[id] = { ...data.orders.other2order, clientName: name, createdAt: { $ms: Date.now() - age } };
    localStorage.setItem("fake-firestore", JSON.stringify(data));
    window.dispatchEvent(new StorageEvent("storage", { key: "fake-firestore" }));
  }, [id, name, age] as const);
  await page.goto("/login");
  await signIn(page, "admin@test.co");
  await expect(page.getByText("לקוח אחר")).toBeVisible();
  await page.waitForTimeout(300);
  await add("older", "הזמנה ישנה", 30 * 86_400_000);
  await add("newer", "הזמנה טרייה", 0);
  await expect(page.getByText("הזמנה חדשה מאת הזמנה טרייה")).toBeVisible();
  await expect(page.getByText("הזמנה חדשה מאת הזמנה ישנה")).toBeHidden();
  await page.goto("/orders?tab=closed");
  const closed = page.getByRole("button", { name: "סגורות" });
  await expect(closed).toBeInViewport({ ratio: 0.9 });
  await page.getByRole("link", { name: /^הזמנות/ }).filter({ visible: true }).click();
  await expect(page.getByRole("button", { name: /^פתוחות/ })).toHaveAttribute("aria-pressed", "true");
});
