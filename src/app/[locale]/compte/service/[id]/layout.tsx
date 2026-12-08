import { getTranslations } from "next-intl/server";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { TabsNav } from "@/components/restaurants/tabs-nav";
import { loadTeamPage } from "@/components/team/pages";
import { BackLink } from "@/components/ui/back-link";
import { requireUser } from "@/lib/auth/session";
import { teamNav } from "@/lib/team";

/**
 * Team area of one restaurant: what a waiter or manager sees after signing in on the
 * shared tablet. No billing, design, links or menu editing here (see src/lib/team.ts).
 */
export default async function TeamLayout({ children, params }: LayoutProps<"/[locale]/compte/service/[id]">) {
  const { id } = await params;
  const user = await requireUser(`/compte/service/${id}`);
  const data = await loadTeamPage(user, id, "board");
  const t = await getTranslations("team");
  const base = `/compte/service/${id}`;
  const labels = { board: t("navBoard"), availability: t("navAvailability"), stats: t("navStats") } as const;
  const hrefs = { board: base, availability: `${base}/disponibilite`, stats: `${base}/statistiques` } as const;
  const nav = teamNav(data.role);
  return (
    <div className="space-y-6">
      {data.role === "owner" ? <BackLink href={`/compte/restaurants/${id}`} label={data.restaurant.name} /> : null}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{data.restaurant.name}</h1>
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">{t(`roles.${data.role}`)}</span>
        <span className="text-sm text-muted-foreground">{user.name}</span>
        <span className="ms-auto"><SignOutButton /></span>
      </div>
      {nav.length > 1 ? <TabsNav items={nav.map((k) => ({ href: hrefs[k], label: labels[k], exact: k === "board" }))} /> : null}
      {children}
    </div>
  );
}
