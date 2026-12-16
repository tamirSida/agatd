"use client";
import { signInWithEmailAndPassword } from "firebase/auth";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/states";
import { auth } from "@/lib/firebase";
import { usePageTitle } from "@/lib/dom";
import type { Key } from "@/lib/i18n";
import { useLang, useT } from "@/lib/lang";
import { safeNext } from "@/lib/navigation";
import { sendPasswordLink } from "@/lib/people-actions";
import { useSession } from "@/lib/session";

const errorKey = (code: string): Key =>
  code === "auth/network-request-failed" ? "networkError" : code === "auth/too-many-requests" ? "tooManyAttempts"
    : ["auth/invalid-credential", "auth/user-not-found", "auth/wrong-password", "auth/invalid-email", "auth/user-disabled"].includes(code) ? "badCredentials" : "actionFailed";

export default function LoginPage() {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const { status, user } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ key: Key; error: boolean } | null>(null);

  const [toOrder, setToOrder] = useState(false);
  useEffect(() => setToOrder(new URLSearchParams(window.location.search).has("order")), []);
  usePageTitle(t("signIn"));

  useEffect(() => {
    if (status === "ready") router.replace(safeNext(new URLSearchParams(window.location.search).get("next"), window.location.origin) ?? (user!.role === "client" ? "/" : "/orders"));
    else if (status === "blocked") router.replace("/account");
  }, [status, user, router]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setNotice(null);
    try {
      await action();
    } catch (error) {
      setNotice({ key: errorKey((error as { code?: string }).code ?? ""), error: true });
    }
    setBusy(false);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(async () => { await signInWithEmailAndPassword(auth, email.trim(), password); });
  };
  const forgot = () => {
    if (!email.trim()) return setNotice({ key: "enterEmailFirst", error: true });
    run(async () => {
      // The same answer either way, so this form can't be used to find out who has an account.
      await sendPasswordLink(email.trim(), lang).catch((error) => { if (error.code !== "auth/user-not-found") throw error; });
      setNotice({ key: "resetSent", error: false });
    });
  };

  return (
    <div className="mx-auto grid max-w-md gap-6 pt-4 sm:pt-12">
      <div className="grid gap-1 text-center">
        <h1 className="text-2xl font-bold">{t("signInTitle")}</h1>
        <p className="text-muted">{t(toOrder ? "signInToOrder" : "signInBody")}</p>
      </div>
      <Card>
        <form onSubmit={submit} className="grid gap-4">
          <TextField label={t("email")} type="email" dir="ltr" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          <TextField label={t("password")} type={visible ? "text" : "password"} dir="ltr" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)}
            end={<IconButton label={t(visible ? "hidePassword" : "showPassword")} onClick={() => setVisible(!visible)}>{visible ? <EyeOff className="size-5" /> : <Eye className="size-5" />}</IconButton>} />
          {status === "error" && <p role="alert" className="text-danger">{t("networkError")}</p>}
          <p role={notice?.error ? "alert" : "status"} className={notice?.error ? "text-danger empty:hidden" : "text-muted empty:hidden"}>{notice && t(notice.key)}</p>
          <Button type="submit" size="lg" busy={busy || status === "loading"}>{t("signIn")}</Button>
          <Button variant="ghost" onClick={forgot} disabled={busy}>{t("forgotPassword")}</Button>
        </form>
      </Card>
      <div className="grid justify-items-center gap-2 text-center">
        <p className="text-sm text-muted">{t("noAccountYet")}</p>
        <Link href="/" className="rounded-lg p-2 font-medium text-brand hover:underline">{t("browseCatalog")}</Link>
      </div>
    </div>
  );
}
