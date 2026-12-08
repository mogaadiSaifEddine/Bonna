"use client";
import { Copy, LayoutTemplate, Pencil, Save, Trash2, Wand2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAction } from "@/components/ui/use-action";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { applyMenuTemplate, copyTemplate, deleteTemplate, renameTemplate, saveMenuTemplate } from "@/server/actions/templates";
import type { TemplateView } from "./template-types";

export function MenuTemplates({ restaurantId, templates, canEdit, isAdmin }: { restaurantId: string; templates: TemplateView[]; canEdit: boolean; isAdmin: boolean }) {
  const t = useTranslations("templates");
  const { run, pending } = useAction();
  const { ask, confirmDialog } = useConfirm();
  const [name, setName] = useState("");
  const [predefined, setPredefined] = useState(false);

  const rename = (tpl: TemplateView) => {
    const next = window.prompt(t("renamePrompt"), tpl.name);
    if (next && next.trim() !== tpl.name) run(() => renameTemplate(tpl.id, next));
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t("menuHint")}</p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {templates.map((tpl) => (
          <li key={tpl.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
            <div className="space-y-1">
              <p className="flex items-center gap-2 font-medium">
                <LayoutTemplate className="size-4 text-primary" aria-hidden /> {tpl.name}
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-normal text-muted-foreground">{tpl.owned ? t("mine") : t("predefined")}</span>
              </p>
              {tpl.description ? <p className="text-sm text-muted-foreground">{tpl.description}</p> : null}
              {tpl.count ? <p className="text-xs text-muted-foreground">{t("summary", tpl.count)}</p> : null}
            </div>
            <div className="mt-auto flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={!canEdit || pending}
                onClick={async () => { if (await ask({ message: t("applyConfirm", { name: tpl.name }), destructive: true })) run(() => applyMenuTemplate(restaurantId, tpl.id), { onOk: () => undefined }); }}
              >
                <Wand2 className="size-4" /> {t("use")}
              </Button>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => copyTemplate(tpl.id))}>
                <Copy className="size-4" /> {t("copy")}
              </Button>
              {tpl.manage ? (
                <>
                  <Button size="sm" variant="ghost" disabled={pending} onClick={() => rename(tpl)}><Pencil className="size-4" /> {t("rename")}</Button>
                  <Button size="sm" variant="ghost" disabled={!canEdit || pending} title={t("overwriteHint")} onClick={async () => { if (await ask({ message: t("overwriteConfirm", { name: tpl.name }), destructive: true })) run(() => saveMenuTemplate({ restaurantId, name: tpl.name, replaceId: tpl.id })); }}>
                    <Save className="size-4" /> {t("overwrite")}
                  </Button>
                  <Button size="sm" variant="ghost" disabled={pending} aria-label={t("delete")} onClick={async () => { if (await ask({ message: t("deleteConfirm", { name: tpl.name }), destructive: true })) run(() => deleteTemplate(tpl.id)); }}>
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {canEdit ? (
        <form
          className="flex flex-wrap items-end gap-2 rounded-xl border border-dashed p-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveMenuTemplate({ restaurantId, name, predefined }), { onOk: () => setName("") });
          }}
        >
          <div className="min-w-48 flex-1 space-y-1">
            <label htmlFor="tpl-name" className="text-sm font-medium">{t("saveMine")}</label>
            <Input id="tpl-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("namePlaceholder")} minLength={2} maxLength={80} required />
          </div>
          {isAdmin ? (
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={predefined} onChange={(e) => setPredefined(e.target.checked)} /> {t("asPredefined")}</label>
          ) : null}
          <Button type="submit" variant="outline" disabled={pending}><Save className="size-4" /> {t("save")}</Button>
        </form>
      ) : null}
      {confirmDialog}
    </div>
  );
}
