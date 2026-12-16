"use client";
import { Heart } from "lucide-react";
import Link from "next/link";
import { Guard } from "@/components/guard";
import { ProductCard, PRODUCT_GRID, ProductSheet, useProductSheet } from "@/components/product";
import { buttonClass } from "@/components/ui/button";
import { ErrorMessage, Message, PageHeader, SkeletonList } from "@/components/ui/states";
import { useT } from "@/lib/lang";
import { useSession } from "@/lib/session";
import { useCatalog } from "@/lib/use-catalog";

function Favorites() {
  const t = useT();
  const { client, likes } = useSession();
  const { status, products, reload } = useCatalog();
  const sheet = useProductSheet();
  const liked = products.filter((p) => likes.has(p.id));
  return (
    <>
      <PageHeader title={t("favorites")} />
      {status === "error" ? <ErrorMessage onRetry={() => reload()} />
        : status === "loading" || !client ? <SkeletonList />
        : liked.length ? <ul className={PRODUCT_GRID}>{liked.map((p) => <ProductCard key={p.id} product={p} onOpen={sheet.open} />)}</ul>
        : <Message icon={Heart} title={t("favoritesEmptyTitle")} body={t("favoritesEmptyBody")}><Link href="/" className={buttonClass()}>{t("browse")}</Link></Message>}
      <ProductSheet id={sheet.id} onClose={sheet.close} />
    </>
  );
}

export default function FavoritesPage() {
  return <Guard roles={["client"]}>{() => <Favorites />}</Guard>;
}
