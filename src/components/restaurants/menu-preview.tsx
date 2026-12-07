"use client";
import { RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/** Live phone-sized preview of the public menu; reloads after each saved change. */
export function MenuPreview({ slug, languages, version }: { slug: string; languages: string[]; version: string }) {
  const t = useTranslations("menuEditor");
  const [lang, setLang] = useState(languages[0]);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    // Give revalidation a moment, then reload the frame.
    const id = setTimeout(() => setNonce((n) => n + 1), 800);
    return () => clearTimeout(id);
  }, [version]);
  const src = `/m/${slug}${lang === languages[0] ? "" : `/${lang}`}`;
  return (
    <aside aria-label={t("preview")} className="space-y-2 lg:sticky lg:top-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t("preview")}</h2>
        <div className="flex items-center gap-1">
          {languages.length > 1 ? (
            <select aria-label={t("previewLanguage")} value={lang} onChange={(e) => setLang(e.target.value)} className="h-8 rounded-md border bg-background px-2 text-sm">
              {languages.map((l) => (<option key={l} value={l}>{l.toUpperCase()}</option>))}
            </select>
          ) : null}
          <Button type="button" size="icon" variant="outline" className="size-8" onClick={() => setNonce((n) => n + 1)} aria-label={t("previewRefresh")}>
            <RefreshCw className="size-4" aria-hidden />
          </Button>
        </div>
      </div>
      <div className="mx-auto w-full max-w-[360px] overflow-hidden rounded-[2rem] border-4 border-foreground/80 bg-white shadow-md">
        <iframe key={`${src}-${nonce}`} src={`${src}?preview=${nonce}`} title={t("preview")} className="h-[640px] w-full" loading="lazy" />
      </div>
    </aside>
  );
}
