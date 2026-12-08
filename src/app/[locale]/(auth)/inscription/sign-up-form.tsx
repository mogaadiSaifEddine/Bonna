"use client";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import { authClient } from "@/lib/auth/client";
import { PasswordInput } from "@/components/ui/password-input";
import { safeNext } from "@/lib/safe-next";

/** Maps an auth error to a message the person can act on. */
export function signUpErrorMessage(
  error: { status: number; code?: string },
  m: { tooMany: string; exists: string; passwordShort: string; invalidEmail: string; signUpError: string },
) {
  const code = error.code ?? "";
  if (error.status === 429) return m.tooMany;
  if (code === "USER_ALREADY_EXISTS" || error.status === 422) return m.exists;
  if (code.includes("PASSWORD")) return m.passwordShort;
  if (code.includes("EMAIL")) return m.invalidEmail;
  return m.signUpError;
}

export function SignUpForm() {
  const t = useTranslations("auth");
  const locale = useLocale();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [f, setF] = useState({ name: "", email: "", phone: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      try {
        const { error } = await authClient.signUp.email({
          name: f.name.trim(),
          email: f.email.trim(),
          password: f.password,
          phone: f.phone.trim() || undefined,
          locale,
        } as Parameters<typeof authClient.signUp.email>[0]);
        if (error) {
          setError(
            signUpErrorMessage(error, {
              tooMany: t("tooMany"),
              exists: t("exists"),
              passwordShort: t("passwordShort"),
              invalidEmail: t("invalidEmail"),
              signUpError: t("signUpError"),
            }),
          );
          return;
        }
        window.location.assign(next);
      } catch {
        setError(t("networkError"));
      }
    });
  };

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{t("signUpTitle")}</CardTitle>
        <CardDescription>{t("signUpText")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-3">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className="space-y-2">
            <Label htmlFor="name">{t("name")}</Label>
            <Input id="name" autoComplete="name" required value={f.name} onChange={set("name")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">{t("email")}</Label>
            <Input id="email" type="email" autoComplete="email" inputMode="email" required value={f.email} onChange={set("email")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="phone">{t("phone")}</Label>
            <Input id="phone" type="tel" autoComplete="tel" inputMode="tel" dir="ltr" value={f.phone} onChange={set("phone")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">{t("password")}</Label>
            <PasswordInput id="password" autoComplete="new-password" minLength={8} required value={f.password} onChange={set("password")} labels={{ show: t("showPassword"), hide: t("hidePassword") }} />
            <p className="text-xs text-muted-foreground">{t("passwordHint")}</p>
          </div>
          <Button type="submit" className="w-full" disabled={pending || !f.name || !f.email || f.password.length < 8}>
            {t("signUpSubmit")}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            {t("haveAccount")}{" "}
            <Link href={next === "/compte" ? "/connexion" : `/connexion?next=${encodeURIComponent(next)}`} className="font-medium text-foreground underline">
              {t("submit")}
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
