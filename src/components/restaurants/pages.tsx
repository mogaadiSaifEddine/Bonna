import { ExternalLink } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { MenuLocale } from "@/i18n/routing";
import { isStaff, type SessionUser } from "@/lib/auth/session";
import { canSelfEdit, PLAN_FEATURES, type MenuPlan } from "@/lib/menu-plans";
import { publicFileUrl } from "@/lib/storage";
import { daysLeft, isOnline, todayInTunis } from "@/lib/subscription";
import { waLink } from "@/lib/whatsapp";
import { currentSubscription, ensureMenu, getMenuTree, restaurantViewAccess, subState } from "@/server/menus";
import { getSetting } from "@/server/settings";
import { AboutEditor, GalleryEditor, SpecialsEditor, type GalleryView, type SpecialView } from "./content-editor";
import { listGallery, listSpecials } from "@/server/menu-content";
import { DesignStudio, type ThemeTemplateView } from "./design-studio";
import { resolveTheme } from "@/lib/menu-theme";
import type { ThemeTemplateData } from "@/lib/templates";
import { MenuTemplates } from "@/components/templates/menu-templates";
import { getCurrentUser } from "@/lib/auth/session";
import { listTemplates, templateView } from "@/server/templates";
import { MenuEditor } from "./menu-editor";
import { MenuPreview } from "./menu-preview";
import { MenuSettingsForm } from "./menu-settings-form";
import { ProfileForm } from "./profile-form";
import { CancelSubscriptionButton, RenewForm } from "./subscription-panel";
import { SubscriptionStateBadge } from "./state-badge";
import { TabsNav } from "./tabs-nav";

export async function loadRestaurantPage(user: SessionUser, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const restaurant = await restaurantViewAccess(user, id);
  if (!restaurant) notFound();
  const subscription = await currentSubscription(id);
  const plan: MenuPlan = subscription?.plan ?? "basic";
  const state = subState(subscription);
  const staff = isStaff(user);
  const canEdit = staff || (canSelfEdit(plan) && isOnline(state));
  const menu = await ensureMenu(id);
  return { restaurant, subscription, plan, state, staff, canEdit, menu, features: PLAN_FEATURES[plan] };
}

export type PageData = Awaited<ReturnType<typeof loadRestaurantPage>>;

/** Header + tabs shared by admin and client restaurant pages. */
export async function RestaurantHeader({ data, base }: { data: PageData; base: string }) {
  const t = await getTranslations("restaurants");
  const ts = await getTranslations("subscriptions");
  const { restaurant: r, subscription, state, plan } = data;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{r.name}</h1>
        <SubscriptionStateBadge state={state} />
        <span className="text-sm text-muted-foreground">
          {ts(`plans.${plan}`)}{subscription ? ` · ${ts("until", { date: subscription.endsOn })}` : ""}
        </span>
        <a href={`/m/${r.slug}`} target="_blank" rel="noopener" className="ms-auto inline-flex items-center gap-1 text-sm text-primary underline-offset-2 hover:underline">
          {t("viewPublic")} <ExternalLink className="size-3.5" />
        </a>
      </div>
      <TabsNav
        items={[
          { href: base, label: t("tabProfile"), exact: true },
          { href: `${base}/menu`, label: t("tabMenu") },
          { href: `${base}/contenu`, label: t("tabContent") },
          { href: `${base}/design`, label: t("tabDesign") },
          { href: `${base}/liens`, label: t("tabLinks") },
          { href: `${base}/commandes`, label: t("tabOrders") },
          { href: `${base}/tables`, label: t("tabTables") },
        ]}
      />
    </div>
  );
}

/** Explains why a client cannot edit (basic plan or expired). */
async function EditNotice({ data }: { data: PageData }) {
  if (data.canEdit) return null;
  const t = await getTranslations("restaurants");
  const whatsapp = await getSetting("whatsapp_number");
  const reason = isOnline(data.state) ? "basic" : "expired";
  return (
    <Alert>
      <AlertDescription className="flex flex-wrap items-center gap-2">
        {t(`readOnly.${reason}`)}
        <a className="font-medium text-primary underline" href={waLink(t(`readOnly.${reason}Message`, { name: data.restaurant.name }), whatsapp)} target="_blank" rel="noopener">
          {t("contactWhatsapp")}
        </a>
      </AlertDescription>
    </Alert>
  );
}

export async function RestaurantProfileView({ data, adminSubscription }: { data: PageData; adminSubscription: boolean }) {
  const locale = await getLocale();
  const ts = await getTranslations("subscriptions");
  const r = data.restaurant;
  const prices = adminSubscription ? await getSetting("menu_plans") : null;
  const left = data.subscription ? daysLeft(data.subscription.endsOn, todayInTunis()) : null;
  return (
    <div className="space-y-8">
      <EditNotice data={data} />
      {adminSubscription && prices ? (
        <section className="space-y-3 rounded-xl border p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{ts("title")}</h2>
            {data.subscription ? (
              <span className="text-sm text-muted-foreground">
                {ts("period", { start: data.subscription.startsOn, end: data.subscription.endsOn })}
                {left != null ? ` · ${left >= 0 ? ts("daysLeft", { count: left }) : ts("daysAgo", { count: -left })}` : ""}
              </span>
            ) : <span className="text-sm text-muted-foreground">{ts("none")}</span>}
            {data.subscription && data.subscription.status === "active" ? (
              <span className="ms-auto"><CancelSubscriptionButton subscriptionId={data.subscription.id} /></span>
            ) : null}
          </div>
          <RenewForm
            restaurantId={r.id}
            current={data.subscription && data.subscription.status === "active" ? { plan: data.subscription.plan, billingCycle: data.subscription.billingCycle } : null}
            prices={prices}
          />
        </section>
      ) : null}
      <ProfileForm
        locale={locale}
        staff={data.staff}
        canEdit={data.canEdit}
        languages={data.menu.languages as MenuLocale[]}
        data={{
          id: r.id,
          slug: r.slug,
          name: r.name,
          tagline: r.tagline,
          primaryColor: r.primaryColor,
          accentColor: r.accentColor,
          logoUrl: r.logoUploadId ? publicFileUrl(r.logoUploadId) : null,
          coverUrl: r.coverUploadId ? publicFileUrl(r.coverUploadId) : null,
          address: r.address,
          city: r.city,
          governorate: r.governorate,
          phone: r.phone,
          whatsapp: r.whatsapp,
          wifiSsid: r.wifiSsid,
          wifiPassword: r.wifiPassword,
          wifiSecurity: r.wifiSecurity,
          socials: r.socials,
          googlePlaceId: r.googlePlaceId,
          openingHours: r.openingHours,
        }}
      />
    </div>
  );
}

export async function RestaurantMenuView({ data }: { data: PageData }) {
  const t = await getTranslations("menuEditor");
  const tt = await getTranslations("templates");
  const { menu, features, restaurant } = data;
  const categories = await getMenuTree(menu.id);
  const viewer = await getCurrentUser();
  const locale = await getLocale();
  const tplViews = viewer && (features.structured || data.staff) ? (await listTemplates("menu", viewer)).map((x) => templateView(x, viewer, locale)) : [];
  const languages = [menu.defaultLanguage, ...menu.languages.filter((l) => l !== menu.defaultLanguage)] as MenuLocale[];
  const photoUrls = Object.fromEntries(
    categories.flatMap((c) => c.items).filter((i) => i.photoUploadId).map((i) => [i.photoUploadId!, publicFileUrl(i.photoUploadId!)]),
  );
  const version = JSON.stringify([menu, categories.map((c) => [c.id, c.t, c.active, c.items.map((i) => [i.id, i.t, i.priceMillimes, i.available, i.tags])])]);
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
    <div className="space-y-6">
      <EditNotice data={data} />
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t("settings")}</h2>
        <MenuSettingsForm
          restaurantId={restaurant.id}
          canEdit={data.canEdit}
          structured={features.structured}
          timePrices={features.timePrices}
          allowedLanguages={data.staff ? (["fr", "ar", "en", "de", "it", "ru"] as const) : features.languages}
          menuFileUrl={menu.menuFileUploadId ? publicFileUrl(menu.menuFileUploadId) : null}
          settings={menu}
        />
      </section>
      {features.structured || data.staff ? (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{t("content")}</h2>
          {!features.structured ? <p className="text-sm text-muted-foreground">{t("basicStructuredNote")}</p> : null}
          <MenuEditor
            restaurantId={restaurant.id}
            categories={categories}
            languages={languages}
            defaultLanguage={menu.defaultLanguage as MenuLocale}
            photos={features.photos}
            timePrices={features.timePrices}
            canEdit={data.canEdit}
            photoUrls={photoUrls}
          />
        </section>
      ) : null}
      {tplViews.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{tt("title")}</h2>
          <MenuTemplates restaurantId={restaurant.id} templates={tplViews} canEdit={data.canEdit} isAdmin={viewer?.role === "admin"} />
        </section>
      ) : null}
    </div>
    {features.structured && isOnline(data.state) ? <MenuPreview slug={restaurant.slug} languages={languages} version={version} /> : null}
    </div>
  );
}

export async function RestaurantDesignView({ data }: { data: PageData }) {
  const { menu, restaurant, features } = data;
  const viewer = await getCurrentUser();
  const locale = await getLocale();
  const languages = [menu.defaultLanguage, ...menu.languages.filter((l) => l !== menu.defaultLanguage)];
  const templates = viewer
    ? (await listTemplates("theme", viewer)).map((x) => ({ ...templateView(x, viewer, locale), data: x.data as ThemeTemplateData }) as ThemeTemplateView)
    : [];
  return (
    <div className="space-y-6">
      <EditNotice data={data} />
      <DesignStudio
        restaurantId={restaurant.id}
        slug={restaurant.slug}
        languages={features.structured || data.staff ? languages : languages.slice(0, 1)}
        canEdit={data.canEdit}
        isAdmin={viewer?.role === "admin"}
        primary={restaurant.primaryColor}
        accent={restaurant.accentColor}
        theme={resolveTheme(restaurant.menuTheme)}
        templates={templates}
      />
    </div>
  );
}

export async function RestaurantContentView({ data }: { data: PageData }) {
  const t = await getTranslations("content");
  const { menu, restaurant, features } = data;
  const languages = [menu.defaultLanguage, ...menu.languages.filter((l) => l !== menu.defaultLanguage)] as MenuLocale[];
  const [specials, gallery] = await Promise.all([listSpecials(restaurant.id), listGallery(restaurant.id)]);
  const specialViews: SpecialView[] = specials.map((s) => ({
    id: s.id, name: s.name as Record<string, string>, description: (s.description ?? null) as Record<string, string> | null,
    priceMillimes: s.priceMillimes, photoUrl: s.photoUploadId ? publicFileUrl(s.photoUploadId) : null, days: s.days, active: s.active,
  }));
  const galleryViews: GalleryView[] = gallery.map((g) => ({ id: g.id, url: publicFileUrl(g.uploadId) }));
  const allowed = features.structured || data.staff;
  return (
    <div className="max-w-3xl space-y-10">
      <EditNotice data={data} />
      {!allowed ? <p className="rounded-lg bg-muted p-3 text-sm">{t("planLimit")}</p> : null}
      <SpecialsEditor restaurantId={restaurant.id} specials={specialViews} languages={languages} photos={features.photos || data.staff} canEdit={data.canEdit && allowed} />
      <AboutEditor restaurantId={restaurant.id} text={(restaurant.about?.text ?? {}) as Record<string, string>} imageUrl={restaurant.about?.imageUploadId ? publicFileUrl(restaurant.about.imageUploadId) : null} languages={languages} canEdit={data.canEdit && allowed} />
      <GalleryEditor restaurantId={restaurant.id} images={galleryViews} canEdit={data.canEdit && allowed} />
    </div>
  );
}
