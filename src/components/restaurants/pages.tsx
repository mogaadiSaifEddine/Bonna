import { ExternalLink } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Link, redirect } from "@/i18n/navigation";
import type { MenuLocale } from "@/i18n/routing";
import { isStaff, type SessionUser } from "@/lib/auth/session";
import { canSelfEdit, MENU_PLANS, PLAN_FEATURES, type MenuPlan } from "@/lib/menu-plans";
import { money } from "@/lib/money";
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
import { TranslateMenuButton } from "./menu-translate";
import { aiTranslateEnabled } from "@/server/menu-translate";
import { publishedLanguages } from "@/lib/menu-plans";
import { MenuPreview } from "./menu-preview";
import { MenuSettingsForm } from "./menu-settings-form";
import { ProfileForm } from "./profile-form";
import { CancelSubscriptionButton, RenewForm } from "./subscription-panel";
import { SubscriptionStateBadge } from "./state-badge";
import { restaurantOpsRole } from "@/server/team";
import { TabsNav } from "./tabs-nav";

export async function loadRestaurantPage(user: SessionUser, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const restaurant = await restaurantViewAccess(user, id);
  if (!restaurant) {
    // Team members (waiters, managers) never see the owner pages: send them to their board.
    if (await restaurantOpsRole(user, id)) redirect({ href: `/compte/service/${id}`, locale: await getLocale() });
    notFound();
  }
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
          {ts(`plans.${plan}`)}{subscription?.trial ? ` · ${ts("trial")}` : ""}{subscription ? ` · ${ts("until", { date: subscription.endsOn })}` : ""}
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
          { href: `${base}/statistiques`, label: t("tabStats") },
          { href: `${base}/equipe`, label: t("tabTeam") },
        ]}
      />
    </div>
  );
}

/** Short onboarding list on the profile tab; hides itself once every step is done. */
async function FirstRunChecklist({ data, base }: { data: PageData; base: string }) {
  const t = await getTranslations("restaurants");
  const cats = await getMenuTree(data.menu.id);
  const r = data.restaurant;
  const steps = [
    { done: !!(r.address || r.phone), label: t("checkDetails"), href: base },
    { done: cats.some((c) => c.items.length > 0), label: t("checkDishes"), href: `${base}/menu` },
    { done: data.menu.published, label: t("checkPublished"), href: `${base}/menu#menu-settings` },
  ];
  if (steps.every((s) => s.done)) return null;
  return (
    <section aria-labelledby="checklist" className="space-y-2 rounded-xl border p-4">
      <h2 id="checklist" className="font-semibold">{t("checklistTitle")}</h2>
      <ul className="space-y-1.5 text-sm">
        {steps.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span aria-hidden className={s.done ? "text-primary" : "text-muted-foreground"}>{s.done ? "✓" : "○"}</span>
            {s.done ? (
              <span className="text-muted-foreground line-through">{s.label}</span>
            ) : (
              <Link href={s.href} className="min-h-11 inline-flex items-center underline underline-offset-2">{s.label}</Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Plan-gated feature notice with a WhatsApp route to upgrade. */
export async function UpgradeHint({ message }: { message: string }) {
  const t = await getTranslations("restaurants");
  const whatsapp = await getSetting("whatsapp_number");
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-3 text-sm">
      <span>{message}</span>
      <a className="font-medium text-primary underline" href={waLink(message, whatsapp)} target="_blank" rel="noopener">
        {t("upgradeAsk")}
      </a>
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

/**
 * Owner view: trial days left and how to subscribe (prices from settings, WhatsApp to order a plan;
 * Bonna records the payment — cash, transfer or D17 — and starts the subscription from the admin).
 * Hidden while a paid subscription is comfortably running.
 */
async function SubscribePanel({ data }: { data: PageData }) {
  const { subscription, state, restaurant: r } = data;
  const trial = !!subscription?.trial;
  if (subscription && !trial && state === "active") return null;
  const t = await getTranslations("selfServe");
  const ts = await getTranslations("subscriptions");
  const [prices, whatsapp] = await Promise.all([getSetting("menu_plans"), getSetting("whatsapp_number")]);
  const left = subscription ? daysLeft(subscription.endsOn, todayInTunis()) : null;
  const running = left != null && isOnline(state);
  const heading = trial
    ? running ? t("trialLeft", { count: left! + 1 /* today included */ }) : t("trialEnded")
    : !subscription || state === "cancelled" ? t("noSubscription")
    : running ? t("subscriptionEnds", { date: subscription.endsOn }) : t("subscriptionEnded");
  const message = (plan: MenuPlan) => t("subscribeMessage", { plan: ts(`plans.${plan}`), name: r.name, slug: r.slug });
  return (
    <section aria-labelledby="subscribe" className={`space-y-4 rounded-xl border p-4 ${running ? "" : "border-destructive/50"}`}>
      <div className="space-y-1">
        <h2 id="subscribe" className="text-lg font-semibold">{heading}</h2>
        <p className="text-sm text-muted-foreground">{trial && running ? t("trialHint", { date: subscription!.endsOn }) : t("subscribeHint")}</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-3">
        {MENU_PLANS.map((p) => (
          <li key={p} className="flex flex-col gap-2 rounded-lg border p-3">
            <span className="font-medium">{ts(`plans.${p}`)}</span>
            <span className="text-sm tabular-nums">
              {money(prices[p].monthly)} / {t("perMonth")}
              <span className="block text-xs text-muted-foreground">{money(prices[p].yearly)} / {t("perYear")}</span>
            </span>
            <a className="mt-auto inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90" href={waLink(message(p), whatsapp)} target="_blank" rel="noopener">
              {t("choosePlan", { plan: ts(`plans.${p}`) })}
            </a>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        {t("paymentNote")}{" "}
        <Link href="/tarifs" className="underline">{t("comparePlans")}</Link>
      </p>
    </section>
  );
}

export async function RestaurantProfileView({ data, adminSubscription, base }: { data: PageData; adminSubscription: boolean; base: string }) {
  const locale = await getLocale();
  const ts = await getTranslations("subscriptions");
  const r = data.restaurant;
  const prices = adminSubscription ? await getSetting("menu_plans") : null;
  const left = data.subscription ? daysLeft(data.subscription.endsOn, todayInTunis()) : null;
  return (
    <div className="space-y-8">
      <EditNotice data={data} />
      {!adminSubscription ? <SubscribePanel data={data} /> : null}
      <FirstRunChecklist data={data} base={base} />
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
  const tr = await getTranslations("restaurants");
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
  const version = JSON.stringify([menu, categories.map((c) => [c.id, c.t, c.active, c.items.map((i) => [i.id, i.t, i.priceMillimes, i.available, i.tags, i.allergens, i.optionGroups])])]);
  // AI translation: only for editors, only into languages the menu publishes (plan-limited for owners).
  const aiTranslate = data.canEdit && aiTranslateEnabled();
  const translateLanguages = data.staff ? languages : publishedLanguages(data.plan, menu.languages, menu.defaultLanguage);
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
    <div className="space-y-6">
      <EditNotice data={data} />
      {!data.menu.published ? (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{tr("notPublishedTitle")}</span>
            <span>{tr("notPublishedText")}</span>
            <Link href="#menu-settings" className="font-medium text-primary underline">{tr("goToSettings")}</Link>
          </AlertDescription>
        </Alert>
      ) : null}
      <section id="menu-settings" className="scroll-mt-20 space-y-2">
        <h2 className="text-lg font-semibold">{t("settings")}</h2>
        <MenuSettingsForm
          restaurantId={restaurant.id}
          canEdit={data.canEdit}
          fileUpload={!features.structured || data.plan === "basic" || !!menu.menuFileUploadId}
          timePrices={features.timePrices}
          allowedLanguages={data.staff ? (["fr", "ar", "en", "de", "it", "ru"] as const) : features.languages}
          menuFileUrl={menu.menuFileUploadId ? publicFileUrl(menu.menuFileUploadId) : null}
          settings={menu}
        />
      </section>
      {features.structured || data.staff ? (
        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{t("content")}</h2>
            {aiTranslate ? <TranslateMenuButton restaurantId={restaurant.id} languages={translateLanguages} defaultLanguage={translateLanguages[0]} /> : null}
          </div>
          {!features.structured ? <UpgradeHint message={t("basicStructuredNote")} /> : null}
          <MenuEditor
            restaurantId={restaurant.id}
            categories={categories}
            languages={languages}
            defaultLanguage={menu.defaultLanguage as MenuLocale}
            photos={features.photos}
            timePrices={features.timePrices}
            canEdit={data.canEdit}
            photoUrls={photoUrls}
            aiTranslate={aiTranslate}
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
      {!allowed ? <UpgradeHint message={t("planLimit")} /> : null}
      <SpecialsEditor restaurantId={restaurant.id} specials={specialViews} languages={languages} photos={features.photos || data.staff} canEdit={data.canEdit && allowed} />
      <AboutEditor restaurantId={restaurant.id} text={(restaurant.about?.text ?? {}) as Record<string, string>} imageUrl={restaurant.about?.imageUploadId ? publicFileUrl(restaurant.about.imageUploadId) : null} languages={languages} canEdit={data.canEdit && allowed} />
      <GalleryEditor restaurantId={restaurant.id} images={galleryViews} canEdit={data.canEdit && allowed} />
    </div>
  );
}
