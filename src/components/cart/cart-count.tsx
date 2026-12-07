"use client";
import { useCart } from "@/lib/cart/store";

export function CartCount() {
  const n = useCart().length;
  if (!n) return null;
  return (
    <span className="absolute -end-1 -top-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
      {n}
    </span>
  );
}
