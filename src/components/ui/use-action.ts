"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { loose } from "@/lib/i18n-dynamic";

type Failure = { ok: false; error: string };
type Success<R> = Extract<R, { ok: true }>;

export type RunOptions<R> = {
  /** Called with the successful result, before the refresh. */
  onOk?: (r: Success<R>) => void | Promise<void>;
  /** Replaces the default "saved" toast. */
  okMessage?: string;
  /** Skips the success toast entirely. */
  silent?: boolean;
};

/**
 * The one way client components run a server action. It shows the error (mapped from
 * `errors.<code>` in the chosen message namespace, with a `:detail` suffix as description),
 * the success toast, refreshes server data, and exposes `pending` for disabling controls.
 *
 * - `run` returns void, so it can be used directly as a form action or click handler.
 * - `execute` resolves with the result, for callers that need to act on it (close a form, read an id).
 */
export function useAction(namespace: "menuEditor" | "orders" | "adminOrders" | "team" = "menuEditor") {
  const t = loose(useTranslations(namespace));
  const router = useRouter();
  const [pending, setPending] = useState(false);

  const execute = async <R extends { ok: boolean; error?: string }>(fn: () => Promise<R>, opts: RunOptions<R> = {}): Promise<R | Failure> => {
    setPending(true);
    try {
      const res = await fn();
      if (!res.ok) {
        const [code, detail] = (res.error ?? "generic").split(":");
        const key = `errors.${code}`;
        toast.error(t.has(key) ? t(key) : t("errors.generic"), detail ? { description: detail } : undefined);
        return res;
      }
      await opts.onOk?.(res as Success<R>);
      if (opts.okMessage) toast.success(opts.okMessage);
      else if (!opts.silent) toast.success(t("saved"));
      router.refresh();
      return res;
    } catch {
      toast.error(t("errors.generic"));
      return { ok: false, error: "generic" };
    } finally {
      setPending(false);
    }
  };

  const run = <R extends { ok: boolean; error?: string }>(fn: () => Promise<R>, opts: RunOptions<R> = {}): void => {
    void execute(fn, opts);
  };

  return { pending, run, execute };
}
