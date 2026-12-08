"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { useAction } from "@/components/ui/use-action";
import { loose } from "@/lib/i18n-dynamic";
import { phoneFromLoginEmail, TEAM_PASSWORD, TEAM_ROLES, type TeamRole } from "@/lib/team";
import { addTeamMember, removeTeamMember, resetTeamPassword, updateTeamMember } from "@/server/actions/team";
import type { TeamMemberView } from "@/server/team";

const selectClass = "h-10 rounded-md border bg-background px-2 text-sm";

/** Staff tab: the owner creates logins for waiters and managers, and can deactivate or remove them. */
export function TeamManager({ restaurantId, members, canAdd }: { restaurantId: string; members: TeamMemberView[]; canAdd: boolean }) {
  const t = useTranslations("team");
  const ta = useTranslations("auth");
  const { pending, execute, run } = useAction("team");
  const { ask, confirmDialog } = useConfirm();
  const [form, setForm] = useState({ name: "", email: "", phone: "", role: "waiter" as TeamRole, password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const fieldError = (k: string) => (errors[k] ? <p className="text-sm text-destructive">{loose(t)(`fieldErrors.${errors[k]}`)}</p> : null);

  const onAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    const res = await execute(() => addTeamMember({ restaurantId, ...form }), { okMessage: t("added", { name: form.name }) });
    if (res.ok) setForm({ name: "", email: "", phone: "", role: "waiter", password: "" });
    else if ("fieldErrors" in res && res.fieldErrors) setErrors(res.fieldErrors);
  };

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">{t("title")}</h2>
          <p className="text-sm text-muted-foreground">{t("intro")}</p>
        </div>
        {members.length === 0 ? (
          <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-background">
            {members.map((m) => {
              const login = phoneFromLoginEmail(m.email) ?? m.email;
              return (
                <li key={m.id} className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {m.name}
                        {!m.active ? <span className="ms-2 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">{t("inactive")}</span> : null}
                      </p>
                      <p className="truncate text-sm text-muted-foreground" dir="ltr">{login}</p>
                    </div>
                    <select
                      aria-label={t("role")}
                      className={selectClass}
                      value={m.role}
                      disabled={pending}
                      onChange={(e) => run(() => updateTeamMember({ restaurantId, memberId: m.id, role: e.target.value }))}
                    >
                      {TEAM_ROLES.map((r) => (
                        <option key={r} value={r}>{t(`roles.${r}`)}</option>
                      ))}
                    </select>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pending}
                      onClick={() => run(() => updateTeamMember({ restaurantId, memberId: m.id, active: !m.active }), { okMessage: m.active ? t("deactivated") : t("activated") })}
                    >
                      {m.active ? t("deactivate") : t("activate")}
                    </Button>
                    <Button variant="outline" size="sm" disabled={pending} onClick={() => { setResetFor(resetFor === m.id ? null : m.id); setNewPassword(""); }}>
                      {t("resetPassword")}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      disabled={pending}
                      onClick={async () => {
                        if (await ask({ message: t("removeConfirm", { name: m.name }), destructive: true, confirmLabel: t("remove") })) {
                          run(() => removeTeamMember({ restaurantId, memberId: m.id }), { okMessage: t("removed") });
                        }
                      }}
                    >
                      {t("remove")}
                    </Button>
                  </div>
                  {resetFor === m.id ? (
                    <form
                      className="flex flex-wrap items-end gap-2"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const res = await execute(() => resetTeamPassword({ restaurantId, memberId: m.id, password: newPassword }), { okMessage: t("passwordChanged") });
                        if (res.ok) setResetFor(null);
                      }}
                    >
                      <div className="min-w-56 flex-1 space-y-1">
                        <Label htmlFor={`pw-${m.id}`}>{t("newPassword")}</Label>
                        <PasswordInput
                          id={`pw-${m.id}`}
                          autoComplete="new-password"
                          minLength={TEAM_PASSWORD.min}
                          maxLength={TEAM_PASSWORD.max}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          labels={{ show: ta("showPassword"), hide: ta("hidePassword") }}
                        />
                      </div>
                      <Button type="submit" disabled={pending || newPassword.length < TEAM_PASSWORD.min}>{t("save")}</Button>
                    </form>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {canAdd ? (
        <section className="space-y-3 rounded-xl border bg-background p-4">
          <h2 className="text-lg font-semibold">{t("addTitle")}</h2>
          <p className="text-sm text-muted-foreground">{t("addHint")}</p>
          <form onSubmit={onAdd} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="tm-name">{t("name")}</Label>
              <Input id="tm-name" required maxLength={80} value={form.name} onChange={set("name")} aria-invalid={!!errors.name} />
              {fieldError("name")}
            </div>
            <div className="space-y-1">
              <Label htmlFor="tm-role">{t("role")}</Label>
              <select id="tm-role" className={`${selectClass} w-full`} value={form.role} onChange={set("role")}>
                {TEAM_ROLES.map((r) => (
                  <option key={r} value={r}>{t(`roles.${r}`)}</option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">{t(`roleHints.${form.role}`)}</p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="tm-email">{t("emailOptional")}</Label>
              <Input id="tm-email" type="email" dir="ltr" autoComplete="off" maxLength={200} value={form.email} onChange={set("email")} aria-invalid={!!errors.email} />
              {fieldError("email")}
            </div>
            <div className="space-y-1">
              <Label htmlFor="tm-phone">{t("phoneOptional")}</Label>
              <Input id="tm-phone" type="tel" inputMode="tel" dir="ltr" autoComplete="off" maxLength={30} value={form.phone} onChange={set("phone")} aria-invalid={!!errors.phone} />
              {fieldError("phone")}
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="tm-password">{t("initialPassword")}</Label>
              <PasswordInput
                id="tm-password"
                autoComplete="new-password"
                required
                minLength={TEAM_PASSWORD.min}
                maxLength={TEAM_PASSWORD.max}
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                labels={{ show: ta("showPassword"), hide: ta("hidePassword") }}
              />
              <p className="text-xs text-muted-foreground">{t("passwordHint")}</p>
              {fieldError("password")}
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={pending || !form.name.trim() || (!form.email.trim() && !form.phone.trim()) || form.password.length < TEAM_PASSWORD.min}>
                {t("add")}
              </Button>
            </div>
          </form>
        </section>
      ) : null}
      {confirmDialog}
    </div>
  );
}
