"use client";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLocale } from "next-intl";
import { useState } from "react";
import type { TemplateView } from "@/components/templates/template-types";
import type { LinkKind } from "@/lib/links";
import type { LinkTemplateData } from "@/lib/templates";
import { useAction } from "@/components/ui/use-action";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { LINK_KINDS } from "@/lib/links";
import { createLink, deleteLink, updateLink } from "@/server/actions/links";

export function CreateLinkButton({ restaurants, restaurantId, templates = [] }: { restaurants: { id: string; name: string }[]; restaurantId?: string; templates?: TemplateView[] }) {
  const tt = useTranslations("templates");
  const locale = useLocale();
  const [label, setLabel] = useState("");
  const t = useTranslations("links");
  const tc = useTranslations("common");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<string>("menu");
  const { pending, run } = useAction();
  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus className="size-4" /> {t("create")}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t("create")}</DialogTitle></DialogHeader>
          <form
            className="space-y-4"
            action={(fd) =>
              run(
                () => createLink({
                  restaurantId: fd.get("restaurantId"), kind: fd.get("kind"), code: fd.get("code"), targetUrl: fd.get("targetUrl"), label: fd.get("label"),
                }),
                { onOk: (r) => { setOpen(false); if (r.id) router.push(`/admin/liens/${r.id}`); } },
              )
            }
          >
            {templates.length > 0 ? (
              <div className="space-y-1.5">
                <p id="quick-start" className="text-sm font-medium">{tt("link.quick")}</p>
                <div role="group" aria-labelledby="quick-start" className="flex flex-wrap gap-1.5">
                  {templates.map((x) => (
                    <button
                      key={x.id}
                      type="button"
                      className="rounded-full border px-3 py-1 text-sm hover:bg-muted"
                      onClick={() => {
                        const d = x.data as LinkTemplateData;
                        setKind(d.kind as LinkKind);
                        setLabel(d.label[locale] || d.label.fr || "");
                      }}
                    >
                      {x.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="restaurantId">{t("restaurant")}</Label>
              <select id="restaurantId" name="restaurantId" defaultValue={restaurantId ?? ""} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
                <option value="">—</option>
                {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="kind">{t("kind")}</Label>
              <select id="kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value)} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
                {LINK_KINDS.map((k) => <option key={k} value={k}>{t(`kinds.${k}`)}</option>)}
              </select>
              <p className="text-xs text-muted-foreground">{t(`kindHints.${kind as "menu"}`)}</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="code">{t("code")}</Label>
              <Input id="code" name="code" placeholder={t("codeAuto")} pattern="[a-z0-9][a-z0-9\-]{2,39}" dir="ltr" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="targetUrl">{t("target")}</Label>
              <Input id="targetUrl" name="targetUrl" type="url" placeholder={t("targetAuto")} dir="ltr" required={kind === "url"} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="label">{t("label")}</Label>
              <Input id="label" name="label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} placeholder={t("labelHint")} />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tc("cancel")}</Button>
              <Button type="submit" disabled={pending}>{tc("save")}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function EditLinkForm({ link }: { link: { id: string; targetUrl: string; label: string | null; active: boolean } }) {
  const t = useTranslations("links");
  const tc = useTranslations("common");
  const router = useRouter();
  const { pending, run } = useAction();
  const { ask, confirmDialog } = useConfirm();
  return (
    <form
      className="space-y-3 rounded-xl border p-4"
      action={(fd) => run(() => updateLink({ id: link.id, targetUrl: fd.get("targetUrl"), label: fd.get("label"), active: fd.get("active") === "on" }))}
    >
      <div className="space-y-1.5">
        <Label htmlFor="targetUrl">{t("target")}</Label>
        <Input id="targetUrl" name="targetUrl" type="url" defaultValue={link.targetUrl} required dir="ltr" />
        <p className="text-xs text-muted-foreground">{t("targetHint")}</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="label">{t("label")}</Label>
        <Input id="label" name="label" defaultValue={link.label ?? ""} maxLength={120} />
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={link.active} /> {t("active")}</label>
      <div className="flex justify-between gap-2">
        <Button type="submit" size="sm" disabled={pending}>{tc("save")}</Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="text-destructive"
          disabled={pending}
          onClick={async () => { if (await ask({ message: t("confirmDelete"), destructive: true })) run(() => deleteLink(link.id), { onOk: () => router.push("/admin/liens") }); }}
        >
          {tc("delete")}
        </Button>
        {confirmDialog}
      </div>
    </form>
  );
}
