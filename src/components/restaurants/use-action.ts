"use client";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { loose } from "@/lib/i18n-dynamic";

type Result = { ok: true; id?: string } | { ok: false; error: string };

/** Runs a server action, toasts the outcome and refreshes server data. */
export function useAction() {
  const t = useTranslations("menuEditor");
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<Result>, opts: { onOk?: (r: Result & { ok: true }) => void; silent?: boolean } = {}) =>
    start(async () => {
      try {
        const res = await fn();
        if (!res.ok) {
          const lt = loose(t);
          const key = `errors.${res.error.split(":")[0]}`;
          const field = res.error.split(":")[1];
          toast.error(lt.has(key) ? lt(key) : t("errors.generic"), field ? { description: field } : undefined);
          return;
        }
        opts.onOk?.(res);
        if (!opts.silent) toast.success(t("saved"));
        router.refresh();
      } catch {
        toast.error(t("errors.generic"));
      }
    });
  return { pending, run };
}
