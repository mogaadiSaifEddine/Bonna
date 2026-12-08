"use client";
import { Plus, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { useAction } from "@/components/ui/use-action";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { MENU_PLANS, type MenuPlan } from "@/lib/menu-plans";
import { money } from "@/lib/money";
import { deletePack, savePack } from "@/server/actions/catalogue";
import { DtInput, emptyI18n, fromMillimes, I18nFields, NumberField, toMillimes } from "./fields";
import { ImageForm } from "./product-editor";

export type PackProduct = {
  id: string;
  name: Partial<Record<string, string>>;
  groups: { group: string; options: { code: string; label: Partial<Record<string, string>>; isDefault: boolean }[] }[];
};

export type PackEditorData = {
  id?: string;
  slug: string;
  name: Partial<Record<string, string>>;
  description: Partial<Record<string, string>> | null;
  priceMillimes: number;
  menuPlan: MenuPlan | null;
  menuMonths: number | null;
  active: boolean;
  position: number;
  imageUrl: string | null;
  componentsValueMillimes: number | null;
  items: { productId: string; quantity: number; options: Record<string, string> }[];
};

export function PackEditor({ data, products }: { data: PackEditorData; products: PackProduct[] }) {
  const t = useTranslations("catalogueAdmin");
  const ts = useTranslations("subscriptions");
  const tc = useTranslations("common");
  const { ask, confirmDialog } = useConfirm();
  const locale = useLocale();
  const router = useRouter();
  const { pending, run } = useAction();
  const label = (l: Partial<Record<string, string>>) => l[locale] || l.fr || "";
  const [f, setF] = useState({
    slug: data.slug, name: emptyI18n(data.name), description: emptyI18n(data.description), price: fromMillimes(data.priceMillimes),
    menuPlan: data.menuPlan ?? "", menuMonths: (data.menuMonths ?? "") as number | "", active: data.active, position: data.position as number | "",
  });
  const [items, setItems] = useState(data.items.length ? data.items : [{ productId: products[0]?.id ?? "", quantity: 1, options: {} as Record<string, string> }]);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((cur) => ({ ...cur, [k]: v }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const price = toMillimes(f.price);
    if (!price) {
      toast.error(t("invalidAmount"));
      return;
    }
    run(
      () => savePack({
        id: data.id, slug: f.slug || f.name.fr, name: f.name, description: f.description, priceMillimes: price,
        menuPlan: f.menuPlan || null, menuMonths: f.menuPlan ? Number(f.menuMonths || 12) : null, active: f.active, position: Number(f.position || 0), items,
      }),
      { onOk: (r) => { if (!data.id && r.id) router.push(`/admin/packs/${r.id}`); } },
    );
  };

  return (
    <div className="space-y-8">
      <form onSubmit={submit} className="space-y-8">
        <section className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="slug">{t("slug")}</Label>
              <Input id="slug" value={f.slug} onChange={(e) => set("slug", e.target.value)} placeholder={t("slugAuto")} dir="ltr" />
            </div>
            <DtInput id="price" label={t("packPrice")} value={f.price} onChange={(v) => set("price", v)} />
            <NumberField id="position" label={t("position")} value={f.position} min={0} onChange={(v) => set("position", v)} />
          </div>
          {data.componentsValueMillimes != null ? (
            <p className="text-sm">
              {t("componentsValue")}: <strong>{money(data.componentsValueMillimes)}</strong>
              {toMillimes(f.price) ? ` · ${t("savings")}: ${money(data.componentsValueMillimes - (toMillimes(f.price) ?? 0))}` : ""}
            </p>
          ) : null}
          <I18nFields id="name" label={t("name")} value={f.name} onChange={(v) => set("name", v)} required />
          <I18nFields id="description" label={t("description")} value={f.description} onChange={(v) => set("description", v)} multiline />
          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-1">
              <Label htmlFor="plan">{t("menuPlan")}</Label>
              <select id="plan" value={f.menuPlan} onChange={(e) => set("menuPlan", e.target.value as MenuPlan | "")} className="h-9 rounded-md border bg-background px-2 text-sm">
                <option value="">—</option>
                {MENU_PLANS.map((p) => <option key={p} value={p}>{ts(`plans.${p}`)}</option>)}
              </select>
            </div>
            {f.menuPlan ? <NumberField id="months" label={t("menuMonths")} value={f.menuMonths} min={1} max={36} onChange={(v) => set("menuMonths", v)} /> : null}
            <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} /> {t("active")}</label>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{t("packItems")}</h2>
          {items.map((it, i) => {
            const p = products.find((x) => x.id === it.productId);
            const upd = (patch: Partial<typeof it>) => setItems(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
            return (
              <div key={i} className="flex flex-wrap items-end gap-2 rounded-lg border p-3">
                <div className="min-w-48 flex-1 space-y-1">
                  <Label htmlFor={`ip-${i}`}>{t("product")}</Label>
                  <select id={`ip-${i}`} value={it.productId} onChange={(e) => upd({ productId: e.target.value, options: {} })} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
                    {products.map((x) => <option key={x.id} value={x.id}>{label(x.name)}</option>)}
                  </select>
                </div>
                <NumberField id={`iq-${i}`} label={t("quantity")} value={it.quantity} min={1} onChange={(v) => upd({ quantity: Number(v || 1) })} />
                {p?.groups.map((g) => (
                  <div key={g.group} className="space-y-1">
                    <Label htmlFor={`io-${i}-${g.group}`}>{g.group}</Label>
                    <select
                      id={`io-${i}-${g.group}`}
                      value={it.options[g.group] ?? g.options.find((o) => o.isDefault)?.code ?? g.options[0]?.code}
                      onChange={(e) => upd({ options: { ...it.options, [g.group]: e.target.value } })}
                      className="h-9 rounded-md border bg-background px-2 text-sm"
                    >
                      {g.options.map((o) => <option key={o.code} value={o.code}>{label(o.label)}</option>)}
                    </select>
                  </div>
                ))}
                <Button type="button" size="icon" variant="ghost" aria-label={tc("delete")} disabled={items.length === 1} onClick={() => setItems(items.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
              </div>
            );
          })}
          <Button type="button" size="sm" variant="outline" onClick={() => setItems([...items, { productId: products[0]?.id ?? "", quantity: 1, options: {} }])}>
            <Plus className="size-4" /> {t("addItem")}
          </Button>
          <p className="text-xs text-muted-foreground">{t("packRule")}</p>
        </section>

        <div className="sticky bottom-0 -mx-4 flex justify-between gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
          <Button type="submit" disabled={pending}>{tc("save")}</Button>
          {data.id ? (
            <>
              <Button type="button" variant="ghost" className="text-destructive" disabled={pending}
                onClick={async () => { if (await ask({ message: t("confirmDelete"), destructive: true })) run(() => deletePack(data.id!), { onOk: () => router.push("/admin/packs") }); }}>
                {tc("delete")}
              </Button>
              {confirmDialog}
            </>
          ) : null}
        </div>
      </form>
      {data.id ? <ImageForm id={data.id} target="pack" url={data.imageUrl} /> : null}
    </div>
  );
}
