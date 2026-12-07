"use client";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import type { PreflightResult } from "@/db/schema";
import { loose } from "@/lib/i18n-dynamic";
import { uploadPrintFile } from "@/server/actions/design";

export function PrintFileForm({ orderId, itemId, token, locked, spec, current }: {
  orderId: string; itemId: string; token: string | null; locked: boolean;
  spec: { w: number; h: number; bleed: number };
  current: { preflight: PreflightResult | null } | null;
}) {
  const t = useTranslations("design");
  const tp = useTranslations("payment");
  const router = useRouter();
  const [result, setResult] = useState<PreflightResult | null>(current?.preflight ?? null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const lt = loose(t);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t("fileIntro", { bleed: spec.bleed, w: spec.w, h: spec.h })}</p>
      {result && (
        <div className="space-y-2">
          {result.errors.map((e) => (
            <Alert key={e} variant="destructive"><AlertTriangle className="size-4" /><AlertDescription>{lt(`preflight.${e}`, { bleed: spec.bleed })}</AlertDescription></Alert>
          ))}
          {result.warnings.map((w) => (
            <Alert key={w} className="border-amber-300 bg-amber-50"><AlertTriangle className="size-4 text-amber-700" /><AlertDescription>{lt(`preflight.${w}`, { bleed: spec.bleed })}</AlertDescription></Alert>
          ))}
          {result.ok && result.warnings.length === 0 && (
            <Alert className="border-emerald-300 bg-emerald-50"><CheckCircle2 className="size-4 text-emerald-700" /><AlertDescription>{t("fileOk")}</AlertDescription></Alert>
          )}
        </div>
      )}
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {!locked && (
        <form
          className="space-y-3"
          action={(fd) =>
            start(async () => {
              setError(null);
              const res = await uploadPrintFile(fd);
              if (!res.ok) {
                const ltp = loose(tp);
                setError(ltp.has(`upload_errors.${res.error}`) ? ltp(`upload_errors.${res.error}`) : lt.has(`errors.${res.error}`) ? lt(`errors.${res.error}`) : res.error);
                return;
              }
              setResult({ ok: res.data.ok, warnings: res.data.warnings, errors: res.data.errors });
              router.refresh();
            })
          }
        >
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="itemId" value={itemId} />
          {token && <input type="hidden" name="t" value={token} />}
          <Input name="file" type="file" required accept="application/pdf,image/png,image/jpeg" />
          <Button type="submit" className="w-full" disabled={pending}>{t("fileUpload")}</Button>
        </form>
      )}
    </div>
  );
}
