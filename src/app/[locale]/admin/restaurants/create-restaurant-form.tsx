"use client";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useAction } from "@/components/restaurants/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { createRestaurant } from "@/server/actions/subscriptions";

export function CreateRestaurantForm({ clients }: { clients: { id: string; label: string }[] }) {
  const t = useTranslations("restaurants");
  const tc = useTranslations("common");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { pending, run } = useAction();
  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus className="size-4" /> {t("create")}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t("create")}</DialogTitle></DialogHeader>
          <form
            action={(fd) =>
              run(() => createRestaurant({ ownerUserId: fd.get("ownerUserId"), name: fd.get("name"), slug: fd.get("slug") || undefined }), {
                onOk: (res) => { setOpen(false); if (res.id) router.push(`/admin/restaurants/${res.id}`); },
              })
            }
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="ownerUserId">{t("owner")}</Label>
              <select id="ownerUserId" name="ownerUserId" required className="h-9 w-full rounded-md border bg-background px-2 text-sm">
                {clients.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="name">{t("name")}</Label>
              <Input id="name" name="name" required minLength={2} maxLength={80} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="slug">{t("slug")}</Label>
              <Input id="slug" name="slug" maxLength={48} placeholder={t("slugAuto")} />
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
