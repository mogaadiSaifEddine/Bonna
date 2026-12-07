import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { SignUpForm } from "./sign-up-form";

export async function generateMetadata({ params }: PageProps<"/[locale]/inscription">) {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as "fr", namespace: "auth" });
  return { title: t("signUpTitle"), robots: { index: false } };
}

export default async function SignUpPage({ params }: PageProps<"/[locale]/inscription">) {
  const { locale } = await params;
  setRequestLocale(locale as "fr");
  return (
    <Suspense>
      <SignUpForm />
    </Suspense>
  );
}
