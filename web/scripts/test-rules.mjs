// Evaluates firestore.rules with Google's Rules test API: nothing is deployed and no data is read or written.
// Needs gcloud signed in to an account with access: RULES_TEST_ACCOUNT=you@example.com npm run test:rules
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

const PROJECT = "agatd-e37c7";
const account = process.env.RULES_TEST_ACCOUNT;
const token = execFileSync("gcloud", ["auth", "print-access-token", ...(account ? [`--account=${account}`] : [])], { encoding: "utf8" }).trim();
const rules = readFileSync(path.resolve(import.meta.dirname, "../../firestore.rules"), "utf8");

const now = "2026-01-01T10:00:00Z";
const db = "/databases/(default)/documents";
const users = {
  admin: { role: "admin" }, worker: { role: "agent" }, other: { role: "agent" }, buyer: { role: "client", name: "B" },
  blocked: { role: "client", active: false }, firedAdmin: { role: "admin", active: false },
};
const clients = { buyer: { agentId: "worker", cart: [], email: "buyer@x.co", name: "B" }, blocked: { agentId: "worker" } };
const order = { clientId: "buyer", clientEmail: "buyer@x.co", clientName: "B", agentId: "worker", items: [{ barcode: "1" }], notes: "", status: "pending", createdAt: now, updatedAt: now };

const mocks = [
  ...["admin", "worker", "other", "buyer", "blocked", "firedAdmin", "stranger"].flatMap((uid) => [
    { path: `${db}/users/${uid}`, data: users[uid] }, { path: `${db}/clients/${uid}`, data: clients[uid] },
  ]),
].flatMap(({ path: p, data }) => [
  { function: "exists", args: [{ exactValue: p }], result: { value: !!data } },
  ...(data ? [{ function: "get", args: [{ exactValue: p }], result: { value: { data } } }] : []),
]);

const cases = [];
const check = (name, allow, uid, method, doc, { before, after } = {}) => cases.push({ name, test: {
  expectation: allow ? "ALLOW" : "DENY",
  request: { path: `${db}/${doc}`, method, time: now, ...(uid ? { auth: { uid, token: { email: `${uid}@x.co` } } } : { auth: null }), ...(after ? { resource: { data: after } } : {}) },
  ...(before ? { resource: { data: before } } : {}),
  functionMocks: mocks,
} });
const yes = (name, ...rest) => check(name, true, ...rest);
const no = (name, ...rest) => check(name, false, ...rest);

// users
no("a stranger cannot make themselves admin (the v1 hole)", "stranger", "create", "users/stranger", { after: { role: "admin" } });
no("a customer cannot promote themselves", "buyer", "update", "users/buyer", { before: users.buyer, after: { ...users.buyer, role: "admin" } });
no("a deactivated person cannot reactivate themselves", "blocked", "update", "users/blocked", { before: users.blocked, after: { role: "client", active: true } });
yes("a customer edits their own phone", "buyer", "update", "users/buyer", { before: users.buyer, after: { ...users.buyer, phone: "054" } });
for (const role of ["admin", "agent", "client"]) yes(`an admin onboards: ${role}`, "admin", "create", "users/new", { after: { role, name: "n", email: "n@x.co", active: true, createdAt: now } });
no("an admin cannot invent roles", "admin", "create", "users/new", { after: { role: "root" } });
yes("an admin deactivates someone", "admin", "update", "users/buyer", { before: users.buyer, after: { ...users.buyer, active: false } });
no("an admin cannot demote themselves", "admin", "update", "users/admin", { before: users.admin, after: { role: "client" } });
no("a deactivated admin is powerless", "firedAdmin", "create", "users/new", { after: { role: "admin" } });
no("a worker cannot onboard", "worker", "create", "users/new", { after: { role: "client" } });
yes("anyone signed in reads their own profile", "blocked", "get", "users/blocked", { before: users.blocked });
yes("a customer reads their worker's contact details", "buyer", "get", "users/worker", { before: users.worker });
no("a customer cannot read other people", "buyer", "get", "users/other", { before: users.other });
no("a customer cannot list people", "buyer", "list", "users/x", { before: users.other });
no("a customer cannot rename their business", "buyer", "update", "users/buyer", { before: users.buyer, after: { ...users.buyer, name: "Other" } });
yes("a worker edits their own name", "worker", "update", "users/worker", { before: users.worker, after: { ...users.worker, name: "W" } });
// clients
no("profile fields must be text", "buyer", "update", "clients/buyer", { before: clients.buyer, after: { ...clients.buyer, address: { a: 1 } } });
yes("a customer saves delivery details", "buyer", "update", "clients/buyer", { before: clients.buyer, after: { ...clients.buyer, address: "x", phone: "054", contactName: "c" } });
yes("a customer edits their cart", "buyer", "update", "clients/buyer", { before: clients.buyer, after: { ...clients.buyer, cart: [{ barcode: "1" }] } });
no("a customer cannot reassign themselves", "buyer", "update", "clients/buyer", { before: clients.buyer, after: { ...clients.buyer, agentId: "other" } });
no("a deactivated customer cannot use the cart", "blocked", "update", "clients/blocked", { before: clients.blocked, after: { agentId: "worker", cart: [] } });
yes("a worker reads an assigned customer", "worker", "get", "clients/buyer", { before: clients.buyer });
no("a worker cannot read someone else's customer", "other", "get", "clients/buyer", { before: clients.buyer });
yes("v1: a worker creates their own client record", "worker", "create", "clients/worker", { after: { agentId: "worker", likes: [], allowedBrands: [] } });
no("a customer cannot create a client record", "buyer", "create", "clients/buyer", { after: { agentId: "worker" } });
yes("a worker lists assigned customers", "worker", "list", "clients/buyer", { before: clients.buyer });
// orders
yes("a worker lists assigned orders", "worker", "list", "orders/o", { before: order });
no("an unassigned order is hidden from workers", "worker", "get", "orders/o", { before: { ...order, agentId: null } });
no("a missing worker field is not a match", "worker", "get", "clients/x", { before: { email: "x" } });
yes("a customer places an order (v1 shape)", "buyer", "create", "orders/o", { after: order });
yes("a customer places an order (v2 shape)", "buyer", "create", "orders/o", { after: { ...order, delivery: { address: "x" }, history: [] } });
no("no orders under another business's name", "buyer", "create", "orders/o", { after: { ...order, clientName: "Other" } });
yes("v1 sends no name for unnamed customers", "buyer", "create", "orders/o", { after: { ...order, clientName: null } });
no("a new order cannot carry made-up history", "buyer", "create", "orders/o", { after: { ...order, history: [{ status: "pending" }, { status: "processing", by: "W" }] } });
no("cancelling adds one entry only", "buyer", "update", "orders/o", { before: { ...order, history: [{ by: "B" }] }, after: { ...order, status: "cancelled", history: [{ by: "B" }, { by: "W" }, { status: "cancelled" }] } });
no("cancelling cannot rewrite history", "buyer", "update", "orders/o", { before: { ...order, history: [{ by: "B" }] }, after: { ...order, status: "cancelled", history: [{ by: "X" }, { status: "cancelled" }] } });
no("no orders on behalf of others", "other", "create", "orders/o", { after: order });
no("no orders routed to another worker", "buyer", "create", "orders/o", { after: { ...order, agentId: "other" } });
no("no pre-completed orders", "buyer", "create", "orders/o", { after: { ...order, status: "completed" } });
no("no empty orders", "buyer", "create", "orders/o", { after: { ...order, items: [] } });
no("no orders from deactivated customers", "blocked", "create", "orders/o", { after: { ...order, clientId: "blocked", clientEmail: "blocked@x.co" } });
no("no anonymous reads", null, "get", "orders/o", { before: order });
yes("a customer tracks their order", "buyer", "get", "orders/o", { before: order });
yes("the assigned worker reads it", "worker", "get", "orders/o", { before: order });
no("another worker does not", "other", "get", "orders/o", { before: order });
yes("the worker processes it", "worker", "update", "orders/o", { before: order, after: { ...order, status: "processing", history: [{ status: "processing" }] } });
yes("the worker attaches documents and a note", "worker", "update", "orders/o", { before: order, after: { ...order, staffNote: "x", documents: [{ name: "a" }] } });
no("the worker cannot change items", "worker", "update", "orders/o", { before: order, after: { ...order, items: [{ barcode: "2" }] } });
no("another worker cannot process it", "other", "update", "orders/o", { before: order, after: { ...order, status: "processing" } });
no("no unknown statuses", "admin", "update", "orders/o", { before: order, after: { ...order, status: "lost" } });
yes("an admin reassigns it", "admin", "update", "orders/o", { before: order, after: { ...order, agentId: "other" } });
yes("a customer cancels a pending order", "buyer", "update", "orders/o", { before: order, after: { ...order, status: "cancelled", history: [{ status: "cancelled" }] } });
no("a customer cannot cancel once work started", "buyer", "update", "orders/o", { before: { ...order, status: "processing" }, after: { ...order, status: "cancelled" } });
no("a customer cannot advance an order", "buyer", "update", "orders/o", { before: order, after: { ...order, status: "completed" } });
no("a worker cannot delete an order", "worker", "delete", "orders/o", { before: order });
// catalog, notifications
yes("the image map is public", null, "get", "catalog/images", { before: { urls: {} } });
no("a worker cannot change images", "worker", "create", "catalog/images", { after: { urls: {} } });
yes("v1 order notifications still work", "buyer", "create", "notifications/n", { after: { clientId: "buyer", recipientId: "worker", agentId: "worker", read: false, createdAt: now } });
no("no notifications to other people", "buyer", "create", "notifications/n", { after: { clientId: "buyer", recipientId: "other", read: false } });
yes("v1 admin broadcast still works", "buyer", "create", "notifications/n", { after: { clientId: "buyer", recipientType: "admin_broadcast", message: "m", agentId: null, read: false } });
no("no notifications in someone else's name", "buyer", "create", "notifications/n", { after: { clientId: "other", recipientId: "worker", read: false } });

const response = await fetch(`https://firebaserules.googleapis.com/v1/projects/${PROJECT}:test`, {
  method: "POST",
  headers: { Authorization: `Bearer ${token}`, "x-goog-user-project": PROJECT, "Content-Type": "application/json" },
  body: JSON.stringify({ source: { files: [{ name: "firestore.rules", content: rules }] }, testSuite: { testCases: cases.map((c) => c.test) } }),
});
const result = await response.json();
if (!response.ok || result.issues?.some((i) => i.severity === "ERROR") || !result.testResults) {
  console.error(JSON.stringify(result, null, 2).slice(0, 3000));
  process.exit(1);
}
let failed = 0;
result.testResults.forEach((r, i) => {
  if (r.state !== "SUCCESS") { failed++; console.log("✗", cases[i].name, r.debugMessages?.slice(0, 2) ?? "", r.errorPosition ?? ""); }
});
console.log(`${cases.length - failed}/${cases.length} rules tests passed`);
process.exit(failed ? 1 : 0);
