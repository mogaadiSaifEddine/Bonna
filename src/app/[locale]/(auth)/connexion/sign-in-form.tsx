"use client";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Link } from "@/i18n/navigation";
import { authClient } from "@/lib/auth/client";
import { PasswordInput } from "@/components/ui/password-input";
import { safeNext } from "@/lib/safe-next";
import { signInEmailFor } from "@/lib/team";

export function SignInForm() {
  const t = useTranslations("auth");
  const next = safeNext(useSearchParams().get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const onPassword = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      try {
        // Team members without an e-mail sign in with their phone number (see src/lib/team.ts).
        const login = signInEmailFor(email);
        if (!login) {
          setError(t("invalid"));
          return;
        }
        const { error } = await authClient.signIn.email({ email: login, password });
        if (error) {
          setError(error.status === 429 ? t("tooMany") : t("invalid"));
          return;
        }
        // `next` may already contain a locale prefix; navigate with a plain URL.
        window.location.assign(next);
      } catch {
        setError(t("networkError"));
      }
    });
  };

  const onMagic = () => {
    setError(null);
    start(async () => {
      await authClient.signIn.magicLink({ email, callbackURL: next });
      setInfo(t("magicLinkSent"));
    });
  };


  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{t("signInTitle")}</CardTitle>
        <CardDescription>{t("signInText")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {info && (
          <Alert>
            <AlertDescription>{info}</AlertDescription>
          </Alert>
        )}
        <div className="space-y-2">
          <Label htmlFor="email">{t("emailOrPhone")}</Label>
          <Input
            id="email"
            type="text"
            autoComplete="username"
            inputMode="email"
            dir="ltr"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <Button type="button" variant="outline" className="w-full" disabled={pending || !email.includes("@")} onClick={onMagic}>
          {t("magicLink")}
        </Button>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Separator className="flex-1" />
          {t("orPassword")}
          <Separator className="flex-1" />
        </div>
        <form onSubmit={onPassword} className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="password">{t("password")}</Label>
            <PasswordInput
              id="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              labels={{ show: t("showPassword"), hide: t("hidePassword") }}
            />
          </div>
          <Button type="submit" className="w-full" disabled={pending || !email || !password}>
            {t("submit")}
          </Button>
        </form>
        <p className="text-center text-sm text-muted-foreground">
          {t("noAccount")}{" "}
          <Link href={next === "/compte" ? "/inscription" : `/inscription?next=${encodeURIComponent(next)}`} className="font-medium text-foreground underline">
            {t("signUpTitle")}
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
