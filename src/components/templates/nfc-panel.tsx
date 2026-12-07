"use client";
import { Lock, Nfc } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLocale } from "next-intl";
import { CopyButton } from "@/components/ui/copy-button";
import { NFC_TAGS } from "@/lib/links";
import type { NfcTemplateData } from "@/lib/templates";
import { loose } from "@/lib/i18n-dynamic";
import { SimpleTemplates } from "./simple-templates";
import type { TemplateView } from "./template-types";

/** NFC tag templates: pick one to get the chip to order, the support, the write steps and the text to print. */
export function NfcPanel({ templates, bytes, isAdmin }: { templates: TemplateView[]; bytes: number; isAdmin: boolean }) {
  const t = useTranslations("templates");
  const lt = loose(t);
  const locale = useLocale();
  return (
    <section className="space-y-3 rounded-xl border p-4" aria-labelledby="nfc-tpl">
      <h2 id="nfc-tpl" className="flex items-center gap-2 text-lg font-semibold"><Nfc className="size-5" aria-hidden /> {t("nfc.title")}</h2>
      <p className="text-sm text-muted-foreground">{t("nfc.hint")}</p>
      <SimpleTemplates
        kind="nfc"
        templates={templates}
        isAdmin={isAdmin}
        meta={(x) => `${(x.data as Partial<NfcTemplateData> | undefined)?.chip ?? ""} · ${lt(`nfc.forms.${(x.data as Partial<NfcTemplateData> | undefined)?.form ?? "sticker"}`)}`}
        detail={(x) => {
          const d = x.data as NfcTemplateData;
          const fits = bytes <= NFC_TAGS[d.chip];
          const cta = d.cta[locale] || d.cta.fr || Object.values(d.cta)[0] || "";
          return (
            <ul className="space-y-2">
              <li><strong>{t("nfc.order")}</strong> {d.chip} · {lt(`nfc.forms.${d.form}`)}</li>
              <li className={fits ? "" : "text-destructive"}>{fits ? t("nfc.fits", { bytes, cap: NFC_TAGS[d.chip] }) : t("nfc.tooLong", { bytes, cap: NFC_TAGS[d.chip] })}</li>
              {d.lock ? <li className="flex items-center gap-1.5"><Lock className="size-4" aria-hidden /> {t("nfc.lockAdvice")}</li> : null}
              {cta ? <li className="flex items-center gap-2"><span>{t("nfc.print")} <q>{cta}</q></span><CopyButton value={cta} /></li> : null}
            </ul>
          );
        }}
      />
    </section>
  );
}
