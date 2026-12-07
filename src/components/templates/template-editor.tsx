"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAction } from "@/components/restaurants/use-action";
import { LINK_KINDS, type LinkKind } from "@/lib/links";
import { NFC_CHIPS, NFC_FORMS, type LinkTemplateData, type NfcTemplateData } from "@/lib/templates";
import { renameTemplate, saveLinkTemplate, saveNfcTemplate } from "@/server/actions/templates";
import type { TemplateView } from "./template-types";

const LOCALES = ["fr", "ar", "en"] as const;
const selectCls = "h-10 w-full rounded-md border bg-background px-2 text-sm";

/** Create or edit a link / NFC template (the small, structured kinds). */
export function TemplateEditor({
  kind, template, open, onOpenChange, isAdmin,
}: { kind: "link" | "nfc"; template?: TemplateView; open: boolean; onOpenChange: (o: boolean) => void; isAdmin: boolean }) {
  const t = useTranslations("templates");
  const tl = useTranslations("links");
  const { run, pending } = useAction();
  const d = (template?.data ?? {}) as Partial<LinkTemplateData & NfcTemplateData>;
  const [name, setName] = useState(template?.name ?? "");
  const [predefined, setPredefined] = useState(false);
  const [linkKind, setLinkKind] = useState<LinkKind>(d.kind ?? "menu");
  const [chip, setChip] = useState<NfcTemplateData["chip"]>(d.chip ?? "NTAG213");
  const [form, setForm] = useState<NfcTemplateData["form"]>(d.form ?? "sticker");
  const [lock, setLock] = useState(d.lock ?? true);
  const [texts, setTexts] = useState<Record<string, string>>({ fr: "", ar: "", en: "", ...((kind === "link" ? d.label : d.cta) ?? {}) });

  const submit = () => {
    const text = Object.fromEntries(Object.entries(texts).filter(([, v]) => v.trim()));
    const data = kind === "link" ? { kind: linkKind, label: text } : { kind: linkKind, chip, form, lock, cta: text };
    const save = kind === "link" ? saveLinkTemplate : saveNfcTemplate;
    run(
      async () => {
        if (template) {
          const res = await save({ data, replaceId: template.id });
          if (res.ok && name.trim() && name.trim() !== template.name) return renameTemplate(template.id, name);
          return res;
        }
        return save({ name, data, predefined });
      },
      { onOk: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{template ? t("editTitle") : t("newTitle")}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <div className="space-y-1">
            <Label htmlFor="te-name">{t("name")}</Label>
            <Input id="te-name" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={80} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="te-kind">{t("linkKind")}</Label>
            <select id="te-kind" value={linkKind} onChange={(e) => setLinkKind(e.target.value as LinkKind)} className={selectCls}>
              {LINK_KINDS.map((k) => <option key={k} value={k}>{tl(`kinds.${k}`)}</option>)}
            </select>
          </div>
          {kind === "nfc" ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="te-chip">{t("nfc.chip")}</Label>
                <select id="te-chip" value={chip} onChange={(e) => setChip(e.target.value as typeof chip)} className={selectCls}>
                  {NFC_CHIPS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="te-form">{t("nfc.form")}</Label>
                <select id="te-form" value={form} onChange={(e) => setForm(e.target.value as typeof form)} className={selectCls}>
                  {NFC_FORMS.map((f) => <option key={f} value={f}>{t(`nfc.forms.${f}`)}</option>)}
                </select>
              </div>
              <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} /> {t("nfc.lock")}</label>
            </div>
          ) : null}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{kind === "link" ? t("link.label") : t("nfc.cta")}</legend>
            {LOCALES.map((l) => (
              <Input key={l} aria-label={`${kind === "link" ? t("link.label") : t("nfc.cta")} (${l.toUpperCase()})`} placeholder={l.toUpperCase()} dir={l === "ar" ? "rtl" : "ltr"} value={texts[l] ?? ""} onChange={(e) => setTexts({ ...texts, [l]: e.target.value })} maxLength={120} />
            ))}
          </fieldset>
          {isAdmin && !template ? (
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={predefined} onChange={(e) => setPredefined(e.target.checked)} /> {t("asPredefined")}</label>
          ) : null}
          <DialogFooter><Button type="submit" disabled={pending}>{t("save")}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
