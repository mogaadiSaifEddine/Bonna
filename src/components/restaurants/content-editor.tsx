"use client";
/* eslint-disable @next/next/no-img-element */
import { ArrowLeft, ArrowRight, ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MENU_DICT } from "@/lib/menu-i18n";
import { formatTND, money } from "@/lib/money";
import type { MenuLocale } from "@/i18n/routing";
import { addGalleryImages, deleteGalleryImage, deleteSpecial, reorderGallery, saveAbout, saveSpecial, setSpecialActive } from "@/server/actions/menu-content";
import { useAction } from "@/components/ui/use-action";

export type SpecialView = {
  id: string;
  name: Record<string, string>;
  description: Record<string, string> | null;
  priceMillimes: number | null;
  photoUrl: string | null;
  days: string[];
  active: boolean;
};
export type GalleryView = { id: string; url: string };
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const MAX_GALLERY = 12;

const nameOf = (m: Record<string, string>, langs: string[]) => m[langs[0]] || Object.values(m)[0] || "—";

/* ------------------------------ specials ------------------------------ */

export function SpecialsEditor({ restaurantId, specials, languages, photos, canEdit }: { restaurantId: string; specials: SpecialView[]; languages: MenuLocale[]; photos: boolean; canEdit: boolean }) {
  const t = useTranslations("content");
  const { run, pending } = useAction();
  const { ask, confirmDialog } = useConfirm();
  const [editing, setEditing] = useState<SpecialView | "new" | null>(null);
  const days = MENU_DICT[languages[0]].days;
  return (
    <section className="space-y-3" aria-labelledby="c-specials">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 id="c-specials" className="text-lg font-semibold">{t("specials.title")}</h2>
          <p className="text-sm text-muted-foreground">{t("specials.hint")}</p>
        </div>
        {canEdit ? <Button size="sm" onClick={() => setEditing("new")}><Plus className="size-4" /> {t("specials.add")}</Button> : null}
      </div>
      {specials.length === 0 ? <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">{t("specials.empty")}</p> : (
        <ul className="divide-y rounded-xl border">
          {specials.map((s) => (
            <li key={s.id} className={`flex items-center gap-3 p-3 ${s.active ? "" : "bg-muted/50"}`}>
              {photos ? (s.photoUrl ? <img src={s.photoUrl} alt="" className="size-10 shrink-0 rounded object-cover" /> : <span className="flex size-10 shrink-0 items-center justify-center rounded border border-dashed text-muted-foreground"><ImagePlus className="size-4" aria-hidden /></span>) : null}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{nameOf(s.name, languages)}</p>
                <p className="text-xs text-muted-foreground">
                  {s.priceMillimes != null ? `${money(s.priceMillimes)} · ` : ""}
                  {s.days.length ? s.days.map((d) => days[d as keyof typeof days]).join(", ") : t("specials.everyDay")}
                </p>
              </div>
              {canEdit ? (
                <>
                  <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={s.active} disabled={pending} onChange={(e) => run(() => setSpecialActive(restaurantId, s.id, e.target.checked), { silent: true })} /> {t("specials.active")}</label>
                  <Button size="icon" variant="ghost" aria-label={t("edit")} onClick={() => setEditing(s)}><Pencil className="size-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label={t("delete")} disabled={pending} onClick={async () => { if (await ask({ message: t("specials.confirmDelete"), destructive: true })) run(() => deleteSpecial(restaurantId, s.id)); }}><Trash2 className="size-4 text-destructive" /></Button>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {editing ? <SpecialDialog key={editing === "new" ? "new" : editing.id} restaurantId={restaurantId} special={editing === "new" ? null : editing} languages={languages} photos={photos} onClose={() => setEditing(null)} /> : null}
      {confirmDialog}
    </section>
  );
}

function SpecialDialog({ restaurantId, special, languages, photos, onClose }: { restaurantId: string; special: SpecialView | null; languages: MenuLocale[]; photos: boolean; onClose: () => void }) {
  const t = useTranslations("content");
  const tc = useTranslations("common");
  const { run, pending } = useAction();
  const dayNames = MENU_DICT[languages[0]].days;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{special ? t("specials.edit") : t("specials.add")}</DialogTitle></DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            fd.set("restaurantId", restaurantId);
            if (special) fd.set("id", special.id);
            run(() => saveSpecial(fd), { onOk: onClose });
          }}
        >
          {languages.map((l, i) => (
            <fieldset key={l} className="space-y-1.5 rounded-lg border p-3" dir={l === "ar" ? "rtl" : "ltr"}>
              <legend className="px-1 text-xs font-medium uppercase">{l}</legend>
              <Input name={`name.${l}`} aria-label={`${t("specials.name")} (${l.toUpperCase()})`} placeholder={t("specials.name")} defaultValue={special?.name[l] ?? ""} required={i === 0} maxLength={120} />
              <Textarea name={`description.${l}`} aria-label={`${t("specials.description")} (${l.toUpperCase()})`} placeholder={t("specials.description")} defaultValue={special?.description?.[l] ?? ""} maxLength={400} rows={2} />
            </fieldset>
          ))}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sp-price">{t("specials.price")}</Label>
              <Input id="sp-price" name="price" inputMode="decimal" dir="ltr" placeholder="12,500" defaultValue={special?.priceMillimes != null ? formatTND(special.priceMillimes) : ""} />
            </div>
            {photos ? (
              <div className="space-y-1.5">
                <Label htmlFor="sp-photo">{t("specials.photo")}</Label>
                <Input id="sp-photo" name="photo" type="file" accept="image/png,image/jpeg,image/webp" />
                {special?.photoUrl ? <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="removePhoto" /> {t("removePhoto")}</label> : null}
              </div>
            ) : null}
          </div>
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">{t("specials.days")}</legend>
            <div className="flex flex-wrap gap-2">
              {DAYS.map((d) => (
                <label key={d} className="flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm">
                  <input type="checkbox" name="days" value={d} defaultChecked={special?.days.includes(d) ?? false} /> {dayNames[d]}
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{t("specials.daysHint")}</p>
          </fieldset>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={special?.active ?? true} /> {t("specials.active")}</label>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
            <Button type="submit" disabled={pending}>{tc("save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------- about -------------------------------- */

export function AboutEditor({ restaurantId, text, imageUrl, languages, canEdit }: { restaurantId: string; text: Record<string, string>; imageUrl: string | null; languages: MenuLocale[]; canEdit: boolean }) {
  const t = useTranslations("content");
  const { run, pending } = useAction();
  return (
    <section className="space-y-3" aria-labelledby="c-about">
      <div>
        <h2 id="c-about" className="text-lg font-semibold">{t("about.title")}</h2>
        <p className="text-sm text-muted-foreground">{t("about.hint")}</p>
      </div>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          fd.set("restaurantId", restaurantId);
          run(() => saveAbout(fd));
        }}
      >
        <fieldset disabled={!canEdit} className="space-y-3">
          {languages.map((l) => (
            <div key={l} className="space-y-1" dir={l === "ar" ? "rtl" : "ltr"}>
              <Label htmlFor={`about-${l}`} className="text-xs uppercase">{l}</Label>
              <Textarea id={`about-${l}`} name={`text.${l}`} defaultValue={text[l] ?? ""} maxLength={1500} rows={4} placeholder={t("about.placeholder")} />
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            {imageUrl ? <img src={imageUrl} alt="" className="h-16 w-28 rounded-lg object-cover" /> : null}
            <div className="space-y-1">
              <Label htmlFor="about-image">{t("about.image")}</Label>
              <Input id="about-image" name="image" type="file" accept="image/png,image/jpeg,image/webp" className="max-w-64" />
              {imageUrl ? <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="removeImage" /> {t("removePhoto")}</label> : null}
            </div>
          </div>
        </fieldset>
        {canEdit ? <Button type="submit" disabled={pending}>{t("save")}</Button> : null}
      </form>
    </section>
  );
}

/* ------------------------------- gallery ------------------------------- */

export function GalleryEditor({ restaurantId, images, canEdit }: { restaurantId: string; images: GalleryView[]; canEdit: boolean }) {
  const t = useTranslations("content");
  const { run, pending } = useAction();
  const { ask, confirmDialog } = useConfirm();
  const move =(i: number, d: -1 | 1) => {
    const ids = images.map((x) => x.id);
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    run(() => reorderGallery(restaurantId, ids), { silent: true });
  };
  return (
    <section className="space-y-3" aria-labelledby="c-gallery">
      <div>
        <h2 id="c-gallery" className="text-lg font-semibold">{t("gallery.title")}</h2>
        <p className="text-sm text-muted-foreground">{t("gallery.hint", { max: MAX_GALLERY })}</p>
      </div>
      {images.length > 0 ? (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {images.map((g, i) => (
            <li key={g.id} className="space-y-1.5 rounded-lg border p-1.5">
              <img src={g.url} alt="" className="aspect-[4/3] w-full rounded object-cover" />
              {canEdit ? (
                <div className="flex items-center justify-between">
                  <span className="flex">
                    <Button size="icon" variant="ghost" className="size-7" aria-label={t("gallery.earlier")} disabled={pending || i === 0} onClick={() => move(i, -1)}><ArrowLeft className="size-4 rtl:rotate-180" /></Button>
                    <Button size="icon" variant="ghost" className="size-7" aria-label={t("gallery.later")} disabled={pending || i === images.length - 1} onClick={() => move(i, 1)}><ArrowRight className="size-4 rtl:rotate-180" /></Button>
                  </span>
                  <Button size="icon" variant="ghost" className="size-7" aria-label={t("delete")} disabled={pending} onClick={async () => { if (await ask({ message: t("gallery.confirmDelete"), destructive: true })) run(() => deleteGalleryImage(restaurantId, g.id)); }}><Trash2 className="size-4 text-destructive" /></Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">{t("gallery.empty")}</p>}
      {confirmDialog}
      {canEdit ? (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const fd = new FormData(form);
            fd.set("restaurantId", restaurantId);
            run(() => addGalleryImages(fd), { onOk: () => form.reset() });
          }}
        >
          <Input name="photos" type="file" multiple accept="image/png,image/jpeg,image/webp" aria-label={t("gallery.add")} className="max-w-72" required />
          <Button type="submit" variant="outline" disabled={pending || images.length >= MAX_GALLERY}><ImagePlus className="size-4" /> {t("gallery.add")}</Button>
          <span className="text-xs text-muted-foreground">{images.length}/{MAX_GALLERY}</span>
        </form>
      ) : null}
    </section>
  );
}
