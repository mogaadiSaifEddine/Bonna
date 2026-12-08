"use client";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/ui/use-action";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { copyTemplate, deleteTemplate } from "@/server/actions/templates";
import { KindIcon } from "./kind-icon";
import { TemplateEditor } from "./template-editor";
import { TemplateGallery } from "./template-gallery";
import type { TemplateView } from "./template-types";
import type { LinkKind } from "@/lib/links";

/** Gallery + copy / edit / delete / new toolbar for link and NFC templates. */
export function SimpleTemplates({
  kind, templates, isAdmin, detail, meta,
}: {
  kind: "link" | "nfc";
  templates: TemplateView[];
  isAdmin: boolean;
  detail?: (selected: TemplateView) => ReactNode;
  meta?: (t: TemplateView) => ReactNode;
}) {
  const t = useTranslations("templates");
  const { run, pending } = useAction();
  const { ask, confirmDialog } = useConfirm();
  const [id, setId] = useState("");
  const [editing, setEditing] = useState<"new" | "edit" | null>(null);
  const current = templates.find((x) => x.id === id);

  return (
    <div className="space-y-3">
      <TemplateGallery
        items={templates}
        value={id}
        onSelect={setId}
        label={t(`${kind}.title`)}
        mineLabel={t("mine")}
        meta={meta}
        preview={(x) => <KindIcon kind={((x.data?.kind as LinkKind) ?? "url")} className="size-9" />}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => setEditing("new")}><Plus className="size-4" /> {t("newTitle")}</Button>
        {current ? (
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(() => copyTemplate(current.id))}><Copy className="size-4" /> {t("copy")}</Button>
        ) : null}
        {current?.manage ? (
          <>
            <Button type="button" size="sm" variant="outline" onClick={() => setEditing("edit")}><Pencil className="size-4" /> {t("edit")}</Button>
            <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={async () => { if (await ask({ message: t("deleteConfirm", { name: current.name }), destructive: true })) run(() => deleteTemplate(current.id), { onOk: () => setId("") }); }}>
              <Trash2 className="size-4 text-destructive" /> {t("delete")}
            </Button>
          </>
        ) : null}
      </div>
      {current && detail ? <div className="rounded-xl bg-muted/50 p-3 text-sm">{detail(current)}</div> : null}
      {editing ? (
        <TemplateEditor key={`${editing}-${current?.id ?? ""}`} kind={kind} template={editing === "edit" ? current : undefined} open onOpenChange={(o) => !o && setEditing(null)} isAdmin={isAdmin} />
      ) : null}
      {confirmDialog}
    </div>
  );
}
