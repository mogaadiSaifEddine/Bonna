import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { SignInForm } from "./sign-in-form";

export async function generateMetadata({ params }: PageProps<"/[locale]/connexion">) {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as "fr", namespace: "auth" });
  return { title: t("signInTitle"), robots: { index: false } };
}

export default async function SignInPage({ params }: PageProps<"/[locale]/connexion">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}
