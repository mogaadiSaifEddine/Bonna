import { setRequestLocale } from "next-intl/server";
import { SiteHeader } from "@/components/layout/site-header";

export default async function AuthLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 items-start justify-center px-4 py-10">{children}</main>
    </>
  );
}
