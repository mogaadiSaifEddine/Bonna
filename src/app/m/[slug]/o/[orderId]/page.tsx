import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { restaurants } from "@/db/schema";
import { dirFor, menuLocales, type MenuLocale } from "@/i18n/routing";
import { MENU_DICT } from "@/lib/menu-i18n";
import { OrderTracker } from "@/components/ordering/order-tracker";
import { getOrderForDiner, orderingSettings } from "@/server/menu-orders";

export const metadata = { robots: { index: false } };

export default async function OrderPage({ params }: PageProps<"/m/[slug]/o/[orderId]">) {
  const { slug, orderId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) notFound();
  const order = await getOrderForDiner(orderId);
  if (!order || order.slug !== slug) notFound();
  const [restaurant] = await db.select({ name: restaurants.name, primaryColor: restaurants.primaryColor, accentColor: restaurants.accentColor, ordering: restaurants.ordering }).from(restaurants).where(eq(restaurants.slug, slug)).limit(1);
  const locale = (menuLocales as readonly string[]).includes(order.locale) ? (order.locale as MenuLocale) : "fr";
  return (
    <main dir={dirFor(locale)} lang={locale} className="mx-auto max-w-md space-y-6 px-4 py-6" style={{ fontFamily: "system-ui, sans-serif" }}>
      <header className="space-y-1">
        <p className="text-sm opacity-70">{restaurant?.name}</p>
        <h1 className="text-xl font-bold">{MENU_DICT[locale].ordering.trackTitle}</h1>
      </header>
      <OrderTracker
        slug={slug}
        locale={locale}
        initial={order}
        labels={MENU_DICT[locale].ordering}
        selfService={orderingSettings({ ordering: restaurant?.ordering ?? null }).selfService}
        colors={{ primary: restaurant?.primaryColor ?? "#1f2937", accent: restaurant?.accentColor ?? "#f59e0b" }}
      />
    </main>
  );
}
