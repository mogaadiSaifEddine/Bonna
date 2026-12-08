"use client";
/* eslint-disable @next/next/no-img-element */
import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { useAction } from "@/components/ui/use-action";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { deleteProduct, saveProduct, uploadProductImage } from "@/server/actions/catalogue";
import { DtInput, emptyI18n, fromMillimes, I18nFields, NumberField, toMillimes, type I18n } from "./fields";

const CATEGORIES = ["menu", "business_card", "qr_stand", "nfc_stand", "sticker", "flyer", "digital_menu", "other"] as const;
type Mode = "add_per_unit" | "add_flat" | "multiplier";

export type ProductEditorData = {
  id?: string;
  slug: string;
  category: (typeof CATEGORIES)[number];
  name: Partial<Record<string, string>>;
  description: Partial<Record<string, string>> | null;
  specs: { widthMm?: number; heightMm?: number; bleedMm?: number; pages?: number; material?: string } | null;
  requiresDesign: boolean;
  allowOwnFile: boolean;
  freeRevisions: number;
  designFeeMillimes: number;
  minQuantity: number;
  active: boolean;
  position: number;
  imageUrl: string | null;
  tiers: { minQuantity: number; unitPriceMillimes: number }[];
  options: { group: string; code: string; label: Partial<Record<string, string>>; priceMode: Mode; value: number; isDefault: boolean }[];
};

type OptionRow = { group: string; code: string; label: I18n; priceMode: Mode; value: string; isDefault: boolean };
const optValue = (mode: Mode, v: number) => (mode === "multiplier" ? String(v / 1000).replace(".", ",") : fromMillimes(v));
const parseOptValue = (mode: Mode, s: string): number | null => {
  if (mode !== "multiplier") return toMillimes(s);
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) && n > 0 && n <= 100 ? Math.round(n * 1000) : null;
};

export function ProductEditor({ data }: { data: ProductEditorData }) {
  const t = useTranslations("catalogueAdmin");
  const tc = useTranslations("common");
  const router = useRouter();
  const { pending, run } = useAction();
  const { ask, confirmDialog } = useConfirm();
  const [f, setF] = useState({
    slug: data.slug, category: data.category, name: emptyI18n(data.name), description: emptyI18n(data.description),
    widthMm: data.specs?.widthMm ?? ("" as number | ""), heightMm: data.specs?.heightMm ?? ("" as number | ""),
    bleedMm: data.specs?.bleedMm ?? ("" as number | ""), pages: data.specs?.pages ?? ("" as number | ""), material: data.specs?.material ?? "",
    requiresDesign: data.requiresDesign, allowOwnFile: data.allowOwnFile, freeRevisions: data.freeRevisions as number | "",
    designFee: fromMillimes(data.designFeeMillimes), minQuantity: data.minQuantity as number | "", active: data.active, position: data.position as number | "",
  });
  const [tiers, setTiers] = useState(data.tiers.length ? data.tiers.map((x) => ({ minQuantity: x.minQuantity as number | "", price: fromMillimes(x.unitPriceMillimes) })) : [{ minQuantity: 1 as number | "", price: "" }]);
  const [options, setOptions] = useState<OptionRow[]>(data.options.map((o) => ({ ...o, label: emptyI18n(o.label), value: optValue(o.priceMode, o.value) })));
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((cur) => ({ ...cur, [k]: v }));
  const num = (v: number | "") => (v === "" ? undefined : v);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const designFee = toMillimes(f.designFee);
    const tierRows = tiers.map((x) => ({ minQuantity: Number(x.minQuantity), unitPriceMillimes: toMillimes(x.price) }));
    const optRows = options.map((o) => ({ ...o, value: parseOptValue(o.priceMode, o.value) }));
    if (designFee === null || tierRows.some((x) => x.unitPriceMillimes === null) || optRows.some((o) => o.value === null)) {
      toast.error(t("invalidAmount"));
      return;
    }
    run(
      () => saveProduct({
        id: data.id, slug: f.slug || f.name.fr, category: f.category, name: f.name, description: f.description,
        specs: { widthMm: num(f.widthMm), heightMm: num(f.heightMm), bleedMm: num(f.bleedMm), pages: num(f.pages), material: f.material || undefined },
        requiresDesign: f.requiresDesign, allowOwnFile: f.allowOwnFile, freeRevisions: Number(f.freeRevisions || 0), designFeeMillimes: designFee,
        minQuantity: Number(f.minQuantity || 1), active: f.active, position: Number(f.position || 0), tiers: tierRows, options: optRows,
      }),
      { onOk: (r) => { if (!data.id && r.id) router.push(`/admin/produits/${r.id}`); } },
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
            <div className="space-y-1">
              <Label htmlFor="category">{t("category")}</Label>
              <select id="category" value={f.category} onChange={(e) => set("category", e.target.value as typeof f.category)} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
                {CATEGORIES.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
              </select>
            </div>
            <NumberField id="position" label={t("position")} value={f.position} min={0} onChange={(v) => set("position", v)} />
          </div>
          <I18nFields id="name" label={t("name")} value={f.name} onChange={(v) => set("name", v)} required />
          <I18nFields id="description" label={t("description")} value={f.description} onChange={(v) => set("description", v)} multiline />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} /> {t("active")}</label>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{t("print")}</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            <NumberField id="w" label={t("widthMm")} value={f.widthMm} min={1} step={0.5} onChange={(v) => set("widthMm", v)} />
            <NumberField id="h" label={t("heightMm")} value={f.heightMm} min={1} step={0.5} onChange={(v) => set("heightMm", v)} />
            <NumberField id="b" label={t("bleedMm")} value={f.bleedMm} min={0} step={0.5} onChange={(v) => set("bleedMm", v)} />
            <NumberField id="p" label={t("pages")} value={f.pages} min={1} onChange={(v) => set("pages", v)} />
            <div className="space-y-1">
              <Label htmlFor="m">{t("material")}</Label>
              <Input id="m" value={f.material} onChange={(e) => set("material", e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <NumberField id="minq" label={t("minQuantity")} value={f.minQuantity} min={1} onChange={(v) => set("minQuantity", v)} />
            <NumberField id="rev" label={t("freeRevisions")} value={f.freeRevisions} min={0} max={10} onChange={(v) => set("freeRevisions", v)} />
            <DtInput id="fee" label={t("designFee")} value={f.designFee} onChange={(v) => set("designFee", v)} />
          </div>
          <div className="flex flex-wrap gap-6 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={f.requiresDesign} onChange={(e) => set("requiresDesign", e.target.checked)} /> {t("requiresDesign")}</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={f.allowOwnFile} onChange={(e) => set("allowOwnFile", e.target.checked)} /> {t("allowOwnFile")}</label>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{t("tiers")}</h2>
          <p className="text-sm text-muted-foreground">{t("tiersHint")}</p>
          <div className="space-y-2">
            {tiers.map((row, i) => (
              <div key={i} className="flex items-end gap-2">
                <NumberField id={`tq-${i}`} label={t("fromQty")} value={row.minQuantity} min={1} onChange={(v) => setTiers(tiers.map((x, j) => (j === i ? { ...x, minQuantity: v } : x)))} />
                <DtInput id={`tp-${i}`} label={t("unitPrice")} value={row.price} onChange={(v) => setTiers(tiers.map((x, j) => (j === i ? { ...x, price: v } : x)))} />
                <Button type="button" size="icon" variant="ghost" aria-label={tc("delete")} disabled={tiers.length === 1} onClick={() => setTiers(tiers.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
              </div>
            ))}
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => setTiers([...tiers, { minQuantity: "", price: "" }])}><Plus className="size-4" /> {t("addTier")}</Button>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{t("options")}</h2>
          <p className="text-sm text-muted-foreground">{t("optionsHint")}</p>
          <div className="space-y-3">
            {options.map((o, i) => {
              const upd = (patch: Partial<OptionRow>) => setOptions(options.map((x, j) => (j === i ? { ...x, ...patch } : x)));
              return (
                <div key={i} className="space-y-2 rounded-lg border p-3">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-6 sm:items-end">
                    <div className="space-y-1"><Label htmlFor={`og-${i}`}>{t("group")}</Label><Input id={`og-${i}`} value={o.group} onChange={(e) => upd({ group: e.target.value })} placeholder="size" dir="ltr" /></div>
                    <div className="space-y-1"><Label htmlFor={`oc-${i}`}>{t("code")}</Label><Input id={`oc-${i}`} value={o.code} onChange={(e) => upd({ code: e.target.value })} placeholder="a4" dir="ltr" /></div>
                    <div className="space-y-1">
                      <Label htmlFor={`om-${i}`}>{t("priceMode")}</Label>
                      <select id={`om-${i}`} value={o.priceMode} onChange={(e) => upd({ priceMode: e.target.value as Mode, value: e.target.value === "multiplier" ? "1" : "0" })} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
                        {(["add_per_unit", "add_flat", "multiplier"] as const).map((m) => <option key={m} value={m}>{t(`modes.${m}`)}</option>)}
                      </select>
                    </div>
                    {o.priceMode === "multiplier" ? (
                      <div className="space-y-1"><Label htmlFor={`ov-${i}`}>{t("factor")}</Label><Input id={`ov-${i}`} inputMode="decimal" value={o.value} onChange={(e) => upd({ value: e.target.value })} dir="ltr" /></div>
                    ) : (
                      <DtInput id={`ov-${i}`} label={t("amount")} value={o.value} onChange={(v) => upd({ value: v })} />
                    )}
                    <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={o.isDefault} onChange={(e) => setOptions(options.map((x, j) => (x.group === o.group ? { ...x, isDefault: j === i && e.target.checked } : x)))} /> {t("default")}</label>
                    <Button type="button" size="icon" variant="ghost" aria-label={tc("delete")} onClick={() => setOptions(options.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
                  </div>
                  <I18nFields id={`ol-${i}`} label={t("optionLabel")} value={o.label} onChange={(v) => upd({ label: v })} required />
                </div>
              );
            })}
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => setOptions([...options, { group: options.at(-1)?.group ?? "", code: "", label: emptyI18n(), priceMode: "add_per_unit", value: "0", isDefault: false }])}>
            <Plus className="size-4" /> {t("addOption")}
          </Button>
        </section>

        <div className="sticky bottom-0 -mx-4 flex justify-between gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
          <Button type="submit" disabled={pending}>{tc("save")}</Button>
          {data.id ? (
            <>
              <Button type="button" variant="ghost" className="text-destructive" disabled={pending}
                onClick={async () => { if (await ask({ message: t("confirmDelete"), destructive: true })) run(() => deleteProduct(data.id!), { onOk: () => router.push("/admin/produits") }); }}>
                {tc("delete")}
              </Button>
              {confirmDialog}
            </>
          ) : null}
        </div>
      </form>
      {data.id ? <ImageForm id={data.id} target="product" url={data.imageUrl} /> : null}
    </div>
  );
}

export function ImageForm({ id, target, url }: { id: string; target: "product" | "pack"; url: string | null }) {
  const t = useTranslations("catalogueAdmin");
  const { pending, run } = useAction();
  return (
    <form action={(fd) => run(() => uploadProductImage(fd))} className="flex flex-wrap items-center gap-3 rounded-xl border p-4">
      <input type="hidden" name="productId" value={id} />
      <input type="hidden" name="target" value={target} />
      {url ? <img src={url} alt="" className="size-16 rounded object-cover" /> : null}
      <Input name="image" type="file" accept="image/png,image/jpeg,image/webp" aria-label={t("image")} className="max-w-64" />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>{t("uploadImage")}</Button>
    </form>
  );
}
