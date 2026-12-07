import { getTranslations } from "next-intl/server";
import { AdminNav } from "@/components/admin/admin-nav";
import { BrandMark } from "@/components/layout/brand";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";

export const metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: LayoutProps<"/[locale]/admin">) {
  const user = await requireRole(["admin", "designer"], "/admin");
  const t = await getTranslations();
  return (
    <div className="flex min-h-full flex-1 flex-col bg-muted/60 md:flex-row">
      <aside className="tile-pattern bg-[oklch(0.27_0.1_264)] text-white md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:overflow-y-auto">
        <div className="flex h-14 items-center px-4 md:h-16">
          <Link href="/admin" className="flex items-center gap-2 font-heading text-lg font-bold tracking-tight">
            <BrandMark className="[&_rect]:fill-white" />
            {t("common.brand")}
            <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent-foreground">
              {t("admin.title")}
            </span>
          </Link>
        </div>
        <AdminNav role={user.role} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur md:h-16 md:px-6">
          <span className="truncate text-sm">
            <span className="font-medium">{user.name}</span>
            <span className="ms-2 rounded-full bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">{t(`roles.${user.role}`)}</span>
          </span>
          <div className="ms-auto flex items-center gap-2">
            <LocaleSwitcher />
            <SignOutButton />
          </div>
        </header>
        <main className="bo-main min-w-0 flex-1 p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
