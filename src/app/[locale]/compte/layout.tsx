import { setRequestLocale } from "next-intl/server";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";

export default async function AccountLayout({ children, params }: LayoutProps<"/[locale]/compte">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  return (
    <>
      <SiteHeader />
      <div className="flex-1 bg-muted/60">
        <main className="bo-main mx-auto w-full max-w-3xl px-4 py-8">{children}</main>
      </div>
      <SiteFooter />
    </>
  );
}
