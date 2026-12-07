"use client";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { cart } from "@/lib/cart/store";

export function AddPackButton({ packId, slug }: { packId: string; slug: string }) {
  const t = useTranslations("catalogue");
  const router = useRouter();
  return (
    <Button
      size="lg"
      className="mt-6 w-full sm:w-auto"
      onClick={() => {
        cart.add({ kind: "pack", packId, slug, quantity: 1 });
        toast.success(t("added"));
        router.push("/panier");
      }}
    >
      {t("addToCart")}
    </Button>
  );
}
