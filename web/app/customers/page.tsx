"use client";
import { MessageCircle, Phone, Users } from "lucide-react";
import { Guard } from "@/components/guard";
import { buttonClass } from "@/components/ui/button";
import { Card, ErrorMessage, Message, PageHeader, SkeletonList } from "@/components/ui/states";
import { useT } from "@/lib/lang";
import { whatsappUrl } from "@/lib/people";
import type { Person } from "@/lib/types";
import { useClients } from "@/lib/use-live";

function Customers({ user }: { user: Person }) {
  const t = useT();
  const { status, data, retry } = useClients(user);
  return (
    <>
      <PageHeader title={t("customers")} />
      {status === "error" ? <ErrorMessage onRetry={retry} />
        : status === "loading" ? <SkeletonList />
        : !data.length ? <Message icon={Users} title={t("customersEmptyTitle")} body={t("customersEmptyBody")} />
        : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.toSorted((a, b) => a.name.localeCompare(b.name, "he")).map((c) => (
              <li key={c.id}>
                <Card className="grid h-full content-start gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-bold"><bdi>{c.name}</bdi></h2>
                    {[c.contactName, c.address, c.email].filter(Boolean).map((line) => <p key={line} className="truncate text-sm text-muted"><bdi>{line}</bdi></p>)}
                  </div>
                  {c.phone && (
                    <div className="mt-auto flex gap-2">
                      <a href={`tel:${c.phone}`} className={buttonClass({ variant: "secondary", size: "sm" })}><Phone className="size-4" aria-hidden />{t("call")}</a>
                      <a href={whatsappUrl(c.phone)} target="_blank" rel="noreferrer" className={buttonClass({ variant: "secondary", size: "sm" })}><MessageCircle className="size-4" aria-hidden />{t("whatsapp")}</a>
                    </div>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
    </>
  );
}

export default function CustomersPage() {
  return <Guard roles={["agent"]}>{(user) => <Customers user={user} />}</Guard>;
}
