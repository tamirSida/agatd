import type { ClientProfile, Person, Role } from "./types";

type Data = Record<string, any>;
const text = (v: unknown) => (typeof v === "string" ? v : "");

export const toPerson = (id: string, d: Data): Person => ({
  id, email: text(d.email), name: text(d.name) || text(d.email), phone: text(d.phone), role: d.role as Role, active: d.active !== false,
});

export const toClient = (id: string, d: Data): ClientProfile => ({
  id, email: text(d.email), name: text(d.name) || text(d.email), agentId: text(d.agentId) || null,
  phone: text(d.phone), contactName: text(d.contactName), address: text(d.address), taxId: text(d.taxId),
});
