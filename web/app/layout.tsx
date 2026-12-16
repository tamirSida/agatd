import type { Metadata, Viewport } from "next";
import { Heebo } from "next/font/google";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import { translate, type Lang } from "@/lib/i18n";
import { LangProvider } from "@/lib/lang";
import { SessionProvider } from "@/lib/session";
import { CatalogProvider } from "@/lib/use-catalog";
import "./globals.css";

const heebo = Heebo({ subsets: ["hebrew", "latin"], variable: "--font-heebo" });

const getLang = async (): Promise<Lang> => ((await cookies()).get("lang")?.value === "en" ? "en" : "he");

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  return { title: translate(lang, "appName"), description: translate(lang, "tagline"), icons: "/logo.webp", robots: { index: false } };
}
export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang} dir={lang === "he" ? "rtl" : "ltr"} className={heebo.variable}>
      <body>
        <LangProvider lang={lang}>
          <SessionProvider>
            <CatalogProvider><Shell>{children}</Shell></CatalogProvider>
          </SessionProvider>
        </LangProvider>
      </body>
    </html>
  );
}
