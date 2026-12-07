import { asc, isNull } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CreateLinkButton } from "@/components/links/link-forms";
import { LinksTable } from "@/components/links/links-table";
import { db } from "@/db";
import { restaurants } from "@/db/schema";
import { SimpleTemplates } from "@/components/templates/simple-templates";
import { requireRole } from "@/lib/auth/session";
import { listLinks } from "@/server/links";
import { listTemplates, templateView } from "@/server/templates";

export const metadata = { title: "Liens & QR" };

export default async function AdminLinksPage({ params }: PageProps<"/[locale]/admin/liens">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireRole(["admin", "designer"]);
  const t = await getTranslations("links");
  const tt = await getTranslations("templates");
  const linkTemplates = (await listTemplates("link", user)).map((x) => templateView(x, user, locale));
  const [rows, rs] = await Promise.all([
    listLinks(),
    db.select({ id: restaurants.id, name: restaurants.name }).from(restaurants).where(isNull(restaurants.deletedAt)).orderBy(asc(restaurants.name)),
  ]);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <CreateLinkButton restaurants={rs} templates={linkTemplates} />
      </div>
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      <LinksTable rows={rows} mode="staff" showRestaurant />
      <details className="rounded-xl border p-4">
        <summary className="cursor-pointer text-lg font-semibold">{tt("link.title")}</summary>
        <p className="my-2 text-sm text-muted-foreground">{tt("link.hint")}</p>
        <SimpleTemplates kind="link" templates={linkTemplates} isAdmin={user.role === "admin"} />
      </details>
    </div>
  );
}
