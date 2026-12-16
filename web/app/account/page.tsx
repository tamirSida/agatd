"use client";
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "firebase/auth";
import { doc, writeBatch } from "firebase/firestore";
import { LogOut } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Guard } from "@/components/guard";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Card, PageHeader, SkeletonList } from "@/components/ui/states";
import { auth, db } from "@/lib/firebase";
import { focusFirstError } from "@/lib/dom";
import { useT } from "@/lib/lang";
import { isPhone } from "@/lib/people";
import { useSession } from "@/lib/session";
import type { ClientProfile, Person } from "@/lib/types";

function Details({ user, client }: { user: Person; client: ClientProfile | null }) {
  const t = useT();
  const [form, setForm] = useState({ name: user.name, phone: client?.phone || user.phone, contactName: client?.contactName ?? "", address: client?.address ?? "" });
  const [busy, setBusy] = useState(false);
  const [phoneError, setPhoneError] = useState(false);
  const field = (key: keyof typeof form) => ({ value: form[key], onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }) });
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (form.phone.trim() && !isPhone(form.phone)) { setPhoneError(true); return focusFirstError(); }
    setPhoneError(false);
    setBusy(true);
    const batch = writeBatch(db);
    // A business's name is set by an admin: it appears on its orders.
    batch.update(doc(db, "users", user.id), client ? { phone: form.phone.trim() } : { name: form.name.trim(), phone: form.phone.trim() });
    if (client) batch.update(doc(db, "clients", user.id), { phone: form.phone.trim(), contactName: form.contactName.trim(), address: form.address.trim() });
    await batch.commit().then(() => toast.success(t("saved")), () => toast.error(t("actionFailed")));
    setBusy(false);
  };
  return (
    <Card>
      <form onSubmit={submit} className="grid gap-4">
        <h2 className="text-lg font-bold">{t("myDetails")}</h2>
        <TextField label={t(client ? "businessName" : "fullName")} required maxLength={120} disabled={!!client} autoComplete="name" {...field("name")} />
        <TextField label={t("email")} dir="ltr" className="rtl:text-right" disabled value={user.email} readOnly />
        {client && <TextField label={t("contactName")} maxLength={120} autoComplete="name" {...field("contactName")} />}
        <TextField label={t("phone")} type="tel" dir="ltr" className="rtl:text-right" maxLength={40} error={phoneError ? t("invalidPhone") : undefined} autoComplete="tel" {...field("phone")} />
        {client && <TextField label={t("address")} maxLength={300} autoComplete="street-address" {...field("address")} />}
        <Button type="submit" busy={busy}>{t("save")}</Button>
      </form>
    </Card>
  );
}

function Password({ email }: { email: string }) {
  const t = useT();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setWrong(false);
    try {
      await reauthenticateWithCredential(auth.currentUser!, EmailAuthProvider.credential(email, current));
      await updatePassword(auth.currentUser!, next);
      setCurrent("");
      setNext("");
      toast.success(t("passwordChanged"));
    } catch (error) {
      const code = (error as { code?: string }).code ?? "";
      if (["auth/invalid-credential", "auth/wrong-password"].includes(code)) setWrong(true);
      else toast.error(t(code === "auth/too-many-requests" ? "tooManyAttempts" : "actionFailed"));
    }
    setBusy(false);
  };
  return (
    <Card>
      <form onSubmit={submit} className="grid gap-4">
        <h2 className="text-lg font-bold">{t("changePassword")}</h2>
        <input type="email" autoComplete="username" value={email} readOnly hidden />
        <TextField label={t("currentPassword")} type="password" dir="ltr" required autoComplete="current-password" error={wrong ? t("wrongPassword") : undefined} value={current} onChange={(e) => setCurrent(e.target.value)} />
        <TextField label={t("newPassword")} type="password" dir="ltr" required minLength={8} autoComplete="new-password" hint={t("passwordHint")} value={next} onChange={(e) => setNext(e.target.value)} />
        <Button type="submit" variant="secondary" busy={busy}>{t("changePassword")}</Button>
      </form>
    </Card>
  );
}

export default function AccountPage() {
  const t = useT();
  const { client, signOut } = useSession();
  return (
    <Guard roles={["admin", "agent", "client"]}>
      {(user) => (
        <>
          <PageHeader title={t("account")}><Button variant="secondary" onClick={signOut}><LogOut className="size-4 rtl:-scale-x-100" aria-hidden />{t("signOut")}</Button></PageHeader>
          {user.role === "client" && !client ? <SkeletonList /> : <div className="grid items-start gap-5 md:grid-cols-2"><Details user={user} client={client} /><Password email={user.email} /></div>}
        </>
      )}
    </Guard>
  );
}
