import { getTranslations } from "next-intl/server";
import { AdminNav } from "@/components/admin/admin-nav";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";

export const metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: LayoutProps<"/[locale]/admin">) {
  const user = await requireRole(["admin", "designer"], "/admin");
  const t = await getTranslations();
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="flex h-14 items-center gap-3 border-b px-4">
        <Link href="/admin" className="font-bold text-primary">
          {t("common.brand")} · {t("admin.title")}
        </Link>
        <span className="hidden text-sm text-muted-foreground sm:inline">
          {user.name} ({t(`roles.${user.role}`)})
        </span>
        <div className="ms-auto flex items-center gap-2">
          <LocaleSwitcher />
          <SignOutButton />
        </div>
      </header>
      <div className="flex flex-1 flex-col md:flex-row">
        <aside className="border-b md:w-56 md:border-b-0 md:border-e">
          <AdminNav role={user.role} />
        </aside>
        <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
