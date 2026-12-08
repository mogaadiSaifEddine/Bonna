"use client";

import { useCallback, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type ConfirmOptions = {
  title?: string;
  message: string;
  /** Label for the confirm button; defaults to "Continue". */
  confirmLabel?: string;
  /** Style the confirm button as destructive (delete, cancel subscription, rotate all…). */
  destructive?: boolean;
};

/**
 * Accessible replacement for window.confirm. Usage:
 *   const { ask, confirmDialog } = useConfirm();
 *   if (await ask({ message: "…", destructive: true })) { … }
 *   return <>…{confirmDialog}</>;
 * Escape and the close button resolve to false.
 */
export function useConfirm() {
  const t = useTranslations("common");
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);

  const finish = useCallback((value: boolean) => {
    resolver.current?.(value);
    resolver.current = null;
    setOpts(null);
  }, []);

  const ask = useCallback(
    (o: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        resolver.current?.(false); // a new question supersedes an unanswered one
        resolver.current = resolve;
        setOpts(o);
      }),
    [],
  );

  const confirmDialog = (
    <Dialog open={opts !== null} onOpenChange={(open) => { if (!open) finish(false); }}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{opts?.title ?? opts?.message}</DialogTitle>
          {opts?.title ? <DialogDescription>{opts.message}</DialogDescription> : null}
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => finish(false)}>{t("cancel")}</Button>
          <Button variant={opts?.destructive ? "destructive" : "default"} onClick={() => finish(true)} autoFocus>
            {opts?.confirmLabel ?? t("continue")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  return { ask, confirmDialog };
}
