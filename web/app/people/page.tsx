"use client";
import { Copy, MessageCircle, Search, SearchX, UserPlus, Users } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Guard } from "@/components/guard";
import { Button, buttonClass } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { Confirm, Sheet } from "@/components/ui/sheet";
import { ErrorMessage, Message, PageHeader, Pills, SkeletonList } from "@/components/ui/states";
import { normalizeText } from "@/lib/catalog";
import { useLang, useT } from "@/lib/lang";
import { inviteText, validatePerson, whatsappUrl, type PersonErrors } from "@/lib/people";
import { createPerson, EmailExistsError, sendPasswordLink, setActive, updatePerson, type PersonInput } from "@/lib/people-actions";
import type { ClientProfile, Person, Role } from "@/lib/types";
import { useClients, usePeople } from "@/lib/use-live";

const ROLES: Role[] = ["client", "agent", "admin"];

function PersonForm({ person, client, role, workers, isSelf, onClose, onCreated }: {
  person: Person | null; client?: ClientProfile; role: Role; workers: Person[]; isSelf: boolean; onClose(): void; onCreated(input: PersonInput, password: string): void;
}) {
  const t = useT();
  const lang = useLang();
  const [form, setForm] = useState<PersonInput>({
    name: person?.name ?? "", email: person?.email ?? "", phone: person?.phone || client?.phone || "", role: person?.role ?? role,
    agentId: client?.agentId ?? null, contactName: client?.contactName ?? "", address: client?.address ?? "", taxId: client?.taxId ?? "",
  });
  const [errors, setErrors] = useState<PersonErrors>({});
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const field = (key: "name" | "email" | "phone" | "contactName" | "address" | "taxId") => ({ value: form[key], onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }) });
  const error = (key: keyof PersonErrors) => (errors[key] ? t(errors[key]) : undefined);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validatePerson(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    const input = { ...form, name: form.name.trim(), email: form.email.trim().toLowerCase(), phone: form.phone.trim() };
    setBusy(true);
    try {
      if (person) {
        await updatePerson(person.id, input, client?.agentId ?? null);
        toast.success(t("saved"));
        onClose();
      } else onCreated(input, await createPerson(input));
    } catch (e) {
      if (e instanceof EmailExistsError) setErrors({ email: "emailExists" });
      else toast.error(t("actionFailed"));
    }
    setBusy(false);
  };
  const toggleActive = (active: boolean) => setActive(person!.id, active).then(() => { toast.success(t("saved")); onClose(); }, () => toast.error(t("actionFailed")));
  const isClient = form.role === "client";

  return (
    <Sheet open onClose={onClose} title={person ? person.name : t("addPerson")}
      footer={<Button type="submit" form="person" size="lg" busy={busy} className="flex-1">{t(person ? "save" : "create")}</Button>}>
      <form id="person" onSubmit={submit} noValidate className="grid gap-4">
        {!person && (
          <div className="grid gap-2">
            <Pills label={t("role")} value={form.role} onChange={(r) => setForm({ ...form, role: r })} options={ROLES.map((r) => ({ value: r, label: t(`role_${r}`) }))} />
            <p className="text-sm text-muted">{t(`roleHint_${form.role}`)}</p>
          </div>
        )}
        <TextField label={t(isClient ? "businessName" : "fullName")} autoComplete="off" error={error("name")} {...field("name")} />
        <TextField label={t("email")} type="email" dir="ltr" autoComplete="off" disabled={!!person} error={error("email")} {...field("email")} />
        <TextField label={t("phone")} type="tel" dir="ltr" className="rtl:text-right" autoComplete="off" optional error={error("phone")} {...field("phone")} />
        {isClient && (
          <>
            <SelectField label={t("worker")} value={workers.some((w) => w.id === form.agentId) ? form.agentId! : ""} onChange={(e) => setForm({ ...form, agentId: e.target.value || null })}
              options={[{ value: "", label: t("unassigned") }, ...workers.map((w) => ({ value: w.id, label: w.name }))]} />
            <TextField label={t("contactName")} optional autoComplete="off" {...field("contactName")} />
            <TextField label={t("address")} optional autoComplete="off" {...field("address")} />
            <TextField label={t("taxId")} optional inputMode="numeric" dir="ltr" className="rtl:text-right" autoComplete="off" {...field("taxId")} />
          </>
        )}
      </form>
      {person && (
        <div className="mt-6 grid gap-2 border-t border-line pt-5">
          <Button variant="secondary" onClick={() => sendPasswordLink(person.email, lang).then(() => toast.success(t("resetSentTo", { email: person.email })), () => toast.error(t("actionFailed")))}>{t("sendReset")}</Button>
          {isSelf ? <p className="text-center text-sm text-muted">{t("thisIsYou")}</p>
            : person.active ? <Button variant="dangerGhost" onClick={() => setConfirming(true)}>{t("deactivate")}</Button>
            : <Button variant="secondary" onClick={() => toggleActive(true)}>{t("activate")}</Button>}
          <Confirm open={confirming} onClose={() => setConfirming(false)} onConfirm={() => toggleActive(false)} title={t("deactivateTitle", { name: person.name })} body={t("deactivateBody")} confirm={t("deactivate")} cancel={t("cancel")} />
        </div>
      )}
    </Sheet>
  );
}

function Invite({ person, password, onClose }: { person: PersonInput; password: string; onClose(): void }) {
  const t = useT();
  const lang = useLang();
  const message = inviteText(lang, { name: person.contactName || person.name, email: person.email, password, url: window.location.origin });
  return (
    <Sheet open onClose={onClose} title={t("createdTitle")} footer={<Button variant="secondary" className="flex-1" onClick={onClose}>{t("done")}</Button>}>
      <div className="grid gap-4">
        <p className="text-muted">{t("createdBody")}</p>
        <p className="rounded-xl bg-page p-4 break-words whitespace-pre-line select-all" dir="auto">{message}</p>
        <a href={whatsappUrl(person.phone, message)} target="_blank" rel="noreferrer" className={buttonClass()}><MessageCircle className="size-4" aria-hidden />{t("sendWhatsapp")}</a>
        <Button variant="secondary" onClick={() => navigator.clipboard.writeText(message).then(() => toast.success(t("copied")), () => toast.error(t("actionFailed")))}><Copy className="size-4" aria-hidden />{t("copyInvite")}</Button>
      </div>
    </Sheet>
  );
}

function People({ user }: { user: Person }) {
  const t = useT();
  const people = usePeople(true);
  const clients = useClients(user);
  const [role, setRole] = useState<Role>("client");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Person | "new" | null>(null);
  const [invite, setInvite] = useState<{ person: PersonInput; password: string } | null>(null);

  const clientById = new Map(clients.data.map((c) => [c.id, c]));
  const nameById = new Map(people.data.map((p) => [p.id, p.name]));
  const words = normalizeText(search);
  const shown = people.data
    .filter((p) => p.role === role && (!words || normalizeText(`${p.name} ${p.email} ${p.phone}`).includes(words)))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, "he"));
  const failed = people.status === "error" ? people : clients.status === "error" ? clients : null;

  return (
    <>
      <PageHeader title={t("people")}><Button onClick={() => setEditing("new")}><UserPlus className="size-4" aria-hidden />{t("addPerson")}</Button></PageHeader>
      <div className="mb-4 grid gap-3 lg:grid-cols-[1fr_20rem]">
        <Pills label={t("role")} value={role} onChange={setRole} options={ROLES.map((r) => ({ value: r, label: t(`tab_${r}`), count: people.data.filter((p) => p.role === r).length }))} />
        <div role="search" className="relative">
          <Search className="pointer-events-none absolute inset-y-0 start-3.5 my-auto size-5 text-muted" aria-hidden />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t("searchPeople")} placeholder={t("searchPeople")} className="h-11 w-full rounded-xl border border-line bg-white ps-11 pe-3 text-base hover:border-brand/50 focus:border-brand" />
        </div>
      </div>
      {failed ? <ErrorMessage onRetry={failed.retry} />
        : people.status === "loading" || clients.status === "loading" ? <SkeletonList className="h-18" />
        : shown.length ? (
          <ul className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
            {shown.map((p) => {
              const agentId = clientById.get(p.id)?.agentId;
              return (
                <li key={p.id} className="border-b border-line last:border-0">
                  <button type="button" onClick={() => setEditing(p)} className="flex w-full items-center gap-3 p-4 text-start -outline-offset-3 transition-colors hover:bg-brand-soft/60">
                    <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft font-bold text-brand-deep">{p.name.slice(0, 1).toUpperCase()}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium"><bdi>{p.name}</bdi></span>
                      <span className="block truncate text-sm text-muted"><bdi>{p.email}</bdi></span>
                    </span>
                    <span className="grid shrink-0 justify-items-end gap-1 text-sm">
                      {p.role === "client" && <span className={agentId ? "text-muted" : "font-medium text-amber-900"}>{(agentId && nameById.get(agentId)) || t("unassigned")}</span>}
                      {!p.active && <span className="rounded-full bg-slate-200 px-2 text-slate-700">{t("inactive")}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : words ? <Message icon={SearchX} title={t("noPeopleMatch")} body={t("noMatchBody")} />
        : <Message icon={Users} title={t("peopleEmptyTitle")} body={t("peopleEmptyBody")}><Button onClick={() => setEditing("new")}>{t("addPerson")}</Button></Message>}

      {editing && (
        <PersonForm key={editing === "new" ? "new" : editing.id} person={editing === "new" ? null : editing} client={editing === "new" ? undefined : clientById.get(editing.id)} role={role}
          workers={people.data.filter((p) => p.role !== "client" && p.active)} isSelf={editing !== "new" && editing.id === user.id} onClose={() => setEditing(null)}
          onCreated={(person, password) => { setEditing(null); setRole(person.role); setInvite({ person, password }); }} />
      )}
      {invite && <Invite {...invite} onClose={() => setInvite(null)} />}
    </>
  );
}

export default function PeoplePage() {
  return <Guard roles={["admin"]}>{(user) => <People user={user} />}</Guard>;
}
