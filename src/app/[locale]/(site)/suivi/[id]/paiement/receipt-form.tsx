"use client";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { loose } from "@/lib/i18n-dynamic";
import { submitDepositReceipt } from "@/server/actions/payments";

export function ReceiptForm({ orderId, token }: { orderId: string; token: string | null }) {
  const t = useTranslations("payment");
  const tc = useTranslations("checkout.errors");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="space-y-4 rounded-xl border p-4"
      action={(fd) =>
        start(async () => {
          setError(null);
          const res = await submitDepositReceipt(fd);
          if (!res.ok) {
            const key = `upload_errors.${res.error}`;
            const lt = loose(t), ltc = loose(tc);
            setError(lt.has(key) ? lt(key) : ltc.has(res.error) ? ltc(res.error) : tc("generic"));
            return;
          }
          toast.success(t("submitted"));
          router.refresh();
        })
      }
    >
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <input type="hidden" name="orderId" value={orderId} />
      {token && <input type="hidden" name="t" value={token} />}
      <div className="space-y-1.5">
        <Label htmlFor="reference">{t("reference")}</Label>
        <Input id="reference" name="reference" maxLength={120} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="receipt">{t("receipt")}</Label>
        <Input id="receipt" name="receipt" type="file" required accept="image/jpeg,image/png,image/webp,application/pdf" capture="environment" />
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {t("submit")}
      </Button>
    </form>
  );
}
