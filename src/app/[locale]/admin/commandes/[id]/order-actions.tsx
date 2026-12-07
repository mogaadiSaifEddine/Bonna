"use client";
import { Check, Send, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { OrderStatus } from "@/db/schema";
import { useRouter } from "@/i18n/navigation";
import { loose } from "@/lib/i18n-dynamic";
import {
  acceptClientFile,
  assignDesigner,
  confirmPayment,
  recordBalance,
  rejectPayment,
  setCommentResolved,
  setOrderStatus,
  uploadProof,
  type AdminResult,
} from "@/server/actions/admin-orders";

function useAdminAction() {
  const t = useTranslations("adminOrders");
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<AdminResult>, onOk?: () => void) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        const lt = loose(t);
        toast.error(lt.has(`errors.${res.error}`) ? lt(`errors.${res.error}`) : t("errors.generic"));
        return;
      }
      onOk?.();
      if (res.whatsappUrl) {
        toast.success(t("done"), {
          duration: 15000,
          action: { label: t("whatsapp"), onClick: () => window.open(res.whatsappUrl, "_blank", "noopener") },
        });
      } else toast.success(t("done"));
      router.refresh();
    });
  return { pending, run };
}

export function AssignDesigner({ orderId, current, designers, me, isAdmin }: {
  orderId: string; current: string | null; designers: { id: string; name: string }[]; me: string; isAdmin: boolean;
}) {
  const t = useTranslations("adminOrders");
  const { pending, run } = useAdminAction();
  if (!isAdmin) {
    return current === me ? null : (
      <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => assignDesigner(orderId, me))}>
        {t("assignMe")}
      </Button>
    );
  }
  return (
    <select
      aria-label={t("assign")}
      disabled={pending}
      value={current ?? ""}
      onChange={(e) => run(() => assignDesigner(orderId, e.target.value || null))}
      className="h-8 rounded-md border bg-background px-2 text-sm"
    >
      <option value="">{t("unassigned")}</option>
      {designers.map((d) => (
        <option key={d.id} value={d.id}>{d.name}</option>
      ))}
    </select>
  );
}

export function StatusButtons({ orderId, transitions }: { orderId: string; transitions: OrderStatus[] }) {
  const t = useTranslations();
  const { pending, run } = useAdminAction();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <div className="flex flex-wrap gap-2">
      {transitions.filter((s) => s !== "cancelled").map((s) => (
        <Button key={s} size="sm" disabled={pending} onClick={() => run(() => setOrderStatus(orderId, s))}>
          {t("adminOrders.moveTo", { status: t(`status.${s}`) })}
        </Button>
      ))}
      {transitions.includes("cancelled") && (
        <Button size="sm" variant="destructive" disabled={pending} onClick={() => setCancelOpen(true)}>
          {t("adminOrders.confirmCancel")}
        </Button>
      )}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t("adminOrders.confirmCancel")}</DialogTitle></DialogHeader>
          <Textarea placeholder={t("adminOrders.cancelReason")} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          <DialogFooter>
            <Button variant="destructive" disabled={pending || !reason.trim()} onClick={() => run(() => setOrderStatus(orderId, "cancelled", reason), () => setCancelOpen(false))}>
              {t("adminOrders.confirmCancel")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function UploadProofForm({ orderId, itemId }: { orderId: string; itemId: string }) {
  const t = useTranslations("adminOrders");
  const { pending, run } = useAdminAction();
  const [key, setKey] = useState(0);
  return (
    <form
      key={key}
      className="space-y-2 rounded-lg border border-dashed p-3"
      action={(fd) => run(() => uploadProof(fd), () => setKey((k) => k + 1))}
    >
      <div className="text-sm font-medium">{t("uploadProof")}</div>
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="itemId" value={itemId} />
      <Input type="file" name="file" required accept="image/png,image/jpeg,image/webp,application/pdf" />
      <Input name="note" placeholder={t("proofNote")} maxLength={1000} />
      <Button type="submit" size="sm" disabled={pending}><Send className="size-3.5" /> {t("send")}</Button>
    </form>
  );
}

export function AcceptFileButton({ orderId, itemId }: { orderId: string; itemId: string }) {
  const t = useTranslations("adminOrders");
  const { pending, run } = useAdminAction();
  return (
    <Button size="sm" disabled={pending} onClick={() => run(() => acceptClientFile(orderId, itemId))}>
      <Check className="size-3.5" /> {t("acceptFile")}
    </Button>
  );
}

export function ResolveCommentButton({ commentId, resolved, orderId }: { commentId: string; resolved: boolean; orderId: string }) {
  const t = useTranslations("adminOrders");
  const { pending, run } = useAdminAction();
  return (
    <button type="button" disabled={pending} onClick={() => run(() => setCommentResolved(commentId, !resolved, orderId))} className="text-xs text-primary hover:underline">
      {resolved ? t("reopen") : t("markResolved")}
    </button>
  );
}

export function PaymentActions({ paymentId }: { paymentId: string }) {
  const t = useTranslations("adminOrders");
  const { pending, run } = useAdminAction();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" disabled={pending} onClick={() => run(() => confirmPayment(paymentId))}><Check className="size-3.5" /> {t("confirm")}</Button>
      {rejecting ? (
        <>
          <Input className="h-8 w-48" placeholder={t("rejectReason")} value={note} onChange={(e) => setNote(e.target.value)} />
          <Button size="sm" variant="destructive" disabled={pending || !note.trim()} onClick={() => run(() => rejectPayment(paymentId, note), () => setRejecting(false))}>
            {t("reject")}
          </Button>
        </>
      ) : (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => setRejecting(true)}><X className="size-3.5" /> {t("reject")}</Button>
      )}
    </div>
  );
}

export function RecordBalanceButton({ orderId, label }: { orderId: string; label: string }) {
  const { pending, run } = useAdminAction();
  return (
    <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => recordBalance(orderId, "cod"))}>
      {label}
    </Button>
  );
}
