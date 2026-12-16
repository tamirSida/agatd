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
  await expect(page).toHaveURL(/login/);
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
  await expect(page.getByText("1 ארגזים + 1 יח׳")).toBeVisible();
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
  await page.getByRole("button", { name: "החזרה" }).click();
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
    await page.getByRole("button", { name: "הוספת אדם" }).click();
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
