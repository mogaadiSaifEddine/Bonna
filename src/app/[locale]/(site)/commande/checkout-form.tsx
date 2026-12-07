"use client";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { OrderSummary } from "@/components/cart/order-summary";
import { useQuote } from "@/components/cart/use-quote";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Link, useRouter } from "@/i18n/navigation";
import { cart, useCart } from "@/lib/cart/store";
import { loose } from "@/lib/i18n-dynamic";
import { cn } from "@/lib/utils";
import { placeOrder } from "@/server/actions/checkout";

type Prefill = { name: string; email: string; phone: string; governorate: string; city: string; address: string; businessName: string };
type Method = "bank_transfer" | "d17" | "online" | "cod";

export function CheckoutForm({
  locale,
  zones,
  onlinePayment,
  prefill,
}: {
  locale: "fr" | "ar" | "en";
  zones: { code: string; name: string; fee: number }[];
  onlinePayment: boolean;
  prefill: Prefill | null;
}) {
  const t = useTranslations("checkout");
  const tc = useTranslations("cart");
  const router = useRouter();
  const lines = useCart();
  const [form, setForm] = useState<Prefill & { notes: string }>({
    name: prefill?.name ?? "",
    email: prefill?.email ?? "",
    phone: prefill?.phone ?? "",
    governorate: prefill?.governorate ?? "",
    city: prefill?.city ?? "",
    address: prefill?.address ?? "",
    businessName: prefill?.businessName ?? "",
    notes: "",
  });
  const [method, setMethod] = useState<Method>("bank_transfer");
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const { quote } = useQuote(lines, form.governorate || null);

  if (lines.length === 0) {
    return (
      <div className="mt-8 rounded-xl border p-8 text-center">
        <p className="text-muted-foreground">{tc("empty")}</p>
        <Button asChild className="mt-4">
          <Link href="/produits">{tc("browse")}</Link>
        </Button>
      </div>
    );
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const depositDue = (quote?.totals.depositMillimes ?? 1) > 0;
  const methods: Method[] = depositDue
    ? ["bank_transfer", "d17", ...(onlinePayment ? (["online"] as const) : [])]
    : ["cod"];
  const effectiveMethod = methods.includes(method) ? method : methods[0];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    start(async () => {
      const res = await placeOrder({
        ...form,
        paymentMethod: effectiveMethod,
        locale,
        acceptTerms: terms as true,
        cart: lines,
      });
      if (!res.ok) {
        const lt = loose(t);
        setError(lt.has(`errors.${res.error}`) ? lt(`errors.${res.error}`) : t("errors.generic"));
        setFieldErrors(res.fieldErrors ?? {});
        return;
      }
      cart.clear();
      router.push(`/suivi/${res.data.orderId}?t=${res.data.token}&new=1`);
    });
  };

  const err = (k: string) =>
    fieldErrors[k] ? (
      <p className="text-xs text-destructive">
        {fieldErrors[k] === "invalid_phone" ? t("errors.invalid_phone") : fieldErrors[k]}
      </p>
    ) : null;

  return (
    <form onSubmit={submit} className="mt-6 grid gap-8 md:grid-cols-[1fr_340px]" noValidate>
      <div className="space-y-8">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <section className="space-y-4">
          <h2 className="font-semibold">{t("contact")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="name">{t("name")}</Label>
              <Input id="name" autoComplete="name" required value={form.name} onChange={set("name")} aria-invalid={!!fieldErrors.name} />
              {err("name")}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone">{t("phone")}</Label>
              <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="22 123 456" required value={form.phone} onChange={set("phone")} aria-invalid={!!fieldErrors.phone} />
              {err("phone")}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">{t("email")}</Label>
              <Input id="email" type="email" inputMode="email" autoComplete="email" required disabled={!!prefill} value={form.email} onChange={set("email")} aria-invalid={!!fieldErrors.email} />
              {err("email")}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="businessName">{t("businessName")}</Label>
              <Input id="businessName" autoComplete="organization" value={form.businessName} onChange={set("businessName")} />
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="font-semibold">{t("delivery")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="governorate">{t("governorate")}</Label>
              <select
                id="governorate"
                required
                value={form.governorate}
                onChange={set("governorate")}
                aria-invalid={!!fieldErrors.governorate}
                className="h-9 w-full rounded-md border bg-background px-3 text-sm"
              >
                <option value="">{t("chooseGovernorate")}</option>
                {zones.map((z) => (
                  <option key={z.code} value={z.code}>
                    {z.name}
                  </option>
                ))}
              </select>
              {err("governorate")}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="city">{t("city")}</Label>
              <Input id="city" autoComplete="address-level2" value={form.city} onChange={set("city")} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="address">{t("address")}</Label>
              <Input id="address" autoComplete="street-address" required value={form.address} onChange={set("address")} aria-invalid={!!fieldErrors.address} />
              {err("address")}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="notes">{t("notes")}</Label>
              <Textarea id="notes" rows={3} value={form.notes} onChange={set("notes")} />
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-semibold">{t("payment")}</h2>
          <p className="text-sm text-muted-foreground">{t("paymentHint")}</p>
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={t("payment")}>
            {methods.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={effectiveMethod === m}
                onClick={() => setMethod(m)}
                className={cn("rounded-lg border p-3 text-sm", effectiveMethod === m ? "border-primary bg-primary/10 font-medium" : "hover:bg-muted")}
              >
                {t(m)}
              </button>
            ))}
          </div>
        </section>

        <div className="flex items-start gap-2">
          <Checkbox id="terms" checked={terms} onCheckedChange={(v) => setTerms(v === true)} />
          <Label htmlFor="terms" className="text-sm font-normal leading-snug">{t("terms")}</Label>
        </div>
        {!prefill && <p className="text-xs text-muted-foreground">{t("accountNote")}</p>}
      </div>

      <aside className="h-fit space-y-4 rounded-xl border p-4 md:sticky md:top-20">
        <h2 className="font-semibold">{t("summary")}</h2>
        {quote && <OrderSummary quote={quote} showDelivery={!!form.governorate} />}
        <Button type="submit" size="lg" className="w-full" disabled={pending || !terms || !quote?.ok}>
          {t("submit")}
        </Button>
      </aside>
    </form>
  );
}
