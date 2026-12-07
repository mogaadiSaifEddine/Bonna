"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Label } from "@/components/ui/label";
import { QrDesigner, type QrTemplateView } from "./qr-designer";

export type OwnerQrLink = { id: string; label: string; hasWifi: boolean };

/** Lets a restaurant owner pick one of their links, then style its QR code from a template. */
export function OwnerQr({ links, hasLogo, defaultFg, templates }: { links: OwnerQrLink[]; hasLogo: boolean; defaultFg: string; templates: QrTemplateView[] }) {
  const t = useTranslations("templates");
  const [id, setId] = useState(links[0]?.id ?? "");
  const link = links.find((l) => l.id === id);
  if (!link) return null;
  return (
    <div className="space-y-3">
      {links.length > 1 ? (
        <div className="space-y-1">
          <Label htmlFor="owner-qr-link">{t("qrLink")}</Label>
          <select id="owner-qr-link" value={id} onChange={(e) => setId(e.target.value)} className="h-10 w-full rounded-md border bg-background px-2 text-sm sm:w-80">
            {links.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </div>
      ) : null}
      <QrDesigner key={link.id} linkId={link.id} hasLogo={hasLogo} hasWifi={link.hasWifi} defaultFg={defaultFg} templates={templates} />
    </div>
  );
}
