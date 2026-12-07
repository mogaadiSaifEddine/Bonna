"use client";
import { CheckCircle2, ExternalLink, MessageSquarePlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { loose } from "@/lib/i18n-dynamic";
import { cn } from "@/lib/utils";
import { addProofComment, approveProof, requestChanges } from "@/server/actions/design";

type Comment = { id: string; x: number | null; y: number | null; body: string; resolved: boolean; author: string; staff: boolean; date: string };

export function ProofViewer(props: {
  orderId: string; proofId: string; token: string | null; version: number; src: string; isPdf: boolean; width: number; height: number;
  canComment: boolean; canReview: boolean; revisionsLeft: number; nextFeeLabel: string | null; comments: Comment[];
}) {
  const t = useTranslations("design");
  const router = useRouter();
  const imgRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<{ x: number; y: number } | null>(null);
  const [text, setText] = useState("");
  const [general, setGeneral] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"changes" | "approve" | null>(null);
  const [message, setMessage] = useState("");
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const base = { orderId: props.orderId, t: props.token ?? undefined, proofId: props.proofId };
  const lt = loose(t);
  const errText = (code: string) => (lt.has(`errors.${code}`) ? lt(`errors.${code}`) : code);

  const pins = props.comments.filter((c) => c.x != null && c.y != null);
  const pinIndex = new Map(pins.map((c, i) => [c.id, i + 1]));

  const place = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!props.canComment || props.isPdf) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setDraft({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
    setText("");
  };

  const submitComment = (body: string, pin: { x: number; y: number } | null, reset: () => void) =>
    start(async () => {
      setError(null);
      const res = await addProofComment({ ...base, body, x: pin?.x ?? null, y: pin?.y ?? null });
      if (!res.ok) return setError(errText(res.error));
      reset();
      router.refresh();
    });

  return (
    <div className="space-y-4">
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

      {props.isPdf ? (
        <div className="space-y-2 rounded-xl border p-3">
          <object data={props.src} type="application/pdf" className="h-[70vh] w-full rounded" aria-label={t("proof")}>
            <a href={props.src} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary underline">
              <ExternalLink className="size-4" /> {t("pdfProof")}
            </a>
          </object>
          {props.canComment && <p className="text-xs text-muted-foreground">{t("pinsUnavailable")}</p>}
        </div>
      ) : (
        <>
          {props.canComment && <p className="text-sm text-muted-foreground">{t("tapToComment")}</p>}
          {/* Pins are positioned physically (left/top %) so they match the image in both LTR and RTL. */}
          <div
            ref={imgRef}
            dir="ltr"
            className={cn("relative overflow-hidden rounded-xl border bg-muted select-none", props.canComment && "cursor-crosshair")}
            style={{ aspectRatio: `${props.width} / ${props.height}` }}
            onClick={place}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={props.src} alt={`${t("proof")} v${props.version}`} className="absolute inset-0 size-full object-contain" draggable={false} />
            {pins.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActive(c.id);
                  document.getElementById(`c-${c.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
                }}
                className={cn(
                  "absolute flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-xs font-bold shadow-md",
                  c.resolved ? "bg-emerald-600 text-white" : c.staff ? "bg-slate-700 text-white" : "bg-primary text-primary-foreground",
                  active === c.id && "ring-4 ring-amber-400",
                )}
                style={{ left: `${c.x}%`, top: `${c.y}%` }}
                aria-label={`#${pinIndex.get(c.id)}: ${c.body}`}
              >
                {pinIndex.get(c.id)}
              </button>
            ))}
            {draft && (
              <span
                className="absolute size-7 -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full border-2 border-white bg-amber-500 shadow-md"
                style={{ left: `${draft.x}%`, top: `${draft.y}%` }}
                aria-hidden
              />
            )}
          </div>
          {draft && (
            <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
              <Label htmlFor="pin-text">#{pins.length + 1}</Label>
              <Textarea id="pin-text" autoFocus rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("commentPlaceholder")} maxLength={2000} />
              <div className="flex gap-2">
                <Button size="sm" disabled={pending || !text.trim()} onClick={() => submitComment(text, draft, () => setDraft(null))}>
                  {t("addComment")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>×</Button>
              </div>
            </div>
          )}
        </>
      )}

      <section className="space-y-3 rounded-xl border p-4">
        <h2 className="font-semibold">{t("comments")}</h2>
        {props.comments.length === 0 && <p className="text-sm text-muted-foreground">{t("noComments")}</p>}
        <ul className="space-y-3">
          {props.comments.map((c) => (
            <li
              key={c.id}
              id={`c-${c.id}`}
              className={cn("flex gap-3 rounded-lg p-2 text-sm", active === c.id && "bg-amber-50")}
              onMouseEnter={() => setActive(c.id)}
            >
              <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold", pinIndex.has(c.id) ? (c.staff ? "bg-slate-700 text-white" : "bg-primary text-primary-foreground") : "bg-muted")}>
                {pinIndex.get(c.id) ?? "•"}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-xs text-muted-foreground">
                  {c.author} · {c.date}
                  {c.resolved && <span className="ms-2 inline-flex items-center gap-0.5 text-emerald-700"><CheckCircle2 className="size-3" />{t("resolved")}</span>}
                </div>
                <p className="whitespace-pre-wrap break-words">{c.body}</p>
              </div>
            </li>
          ))}
        </ul>
        {props.canComment && (
          <div className="space-y-2 border-t pt-3">
            <Label htmlFor="general">{t("generalComment")}</Label>
            <Textarea id="general" rows={2} value={general} onChange={(e) => setGeneral(e.target.value)} maxLength={2000} />
            <Button size="sm" variant="outline" disabled={pending || !general.trim()} onClick={() => submitComment(general, null, () => setGeneral(""))}>
              <MessageSquarePlus className="size-4" /> {t("addComment")}
            </Button>
          </div>
        )}
      </section>

      {props.canReview && (
        <div className="sticky bottom-0 -mx-4 space-y-2 border-t bg-background/95 p-4 backdrop-blur">
          <p className="text-center text-xs text-muted-foreground">{t("revisionsLeft", { count: props.revisionsLeft })}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="lg" onClick={() => setDialog("changes")}>{t("requestChanges")}</Button>
            <Button size="lg" onClick={() => { setChecked(false); setDialog("approve"); }}>{t("approve")}</Button>
          </div>
        </div>
      )}

      <Dialog open={dialog === "changes"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("requestChanges")}</DialogTitle>
            {props.nextFeeLabel && <DialogDescription className="text-amber-800">{t("extraFeeWarning", { fee: props.nextFeeLabel })}</DialogDescription>}
          </DialogHeader>
          <Label htmlFor="changes-msg">{t("changesMessage")}</Label>
          <Textarea id="changes-msg" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} />
          <DialogFooter>
            <Button
              disabled={pending}
              onClick={() =>
                start(async () => {
                  setError(null);
                  const res = await requestChanges({ ...base, message: message || undefined });
                  setDialog(null);
                  if (!res.ok) return setError(errText(res.error));
                  toast.success(t("changesSent"));
                  router.refresh();
                })
              }
            >
              {t("requestChanges")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "approve"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("approveConfirmTitle", { v: props.version })}</DialogTitle>
          </DialogHeader>
          <div className="flex items-start gap-2">
            <Checkbox id="approve-check" checked={checked} onCheckedChange={(v) => setChecked(v === true)} />
            <Label htmlFor="approve-check" className="text-sm font-normal leading-snug">{t("approveConfirmText")}</Label>
          </div>
          <DialogFooter>
            <Button
              disabled={pending || !checked}
              onClick={() =>
                start(async () => {
                  setError(null);
                  const res = await approveProof({ ...base, confirm: true });
                  setDialog(null);
                  if (!res.ok) return setError(errText(res.error));
                  router.refresh();
                })
              }
            >
              {t("approveConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
