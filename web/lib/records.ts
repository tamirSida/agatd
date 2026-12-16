import type { ClientProfile, Person, Role } from "./types";

type Data = Record<string, any>;

export const toPerson = (id: string, d: Data): Person => ({
  id, email: d.email ?? "", name: d.name || d.email || "", phone: d.phone ?? "", role: d.role as Role, active: d.active !== false,
});

export const toClient = (id: string, d: Data): ClientProfile => ({
  id, email: d.email ?? "", name: d.name || d.email || "", agentId: d.agentId || null,
  phone: d.phone ?? "", contactName: d.contactName ?? "", address: d.address ?? "", taxId: d.taxId ?? "",
});
