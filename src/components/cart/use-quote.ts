"use client";
import { useEffect, useState } from "react";
import type { CartLine } from "@/lib/cart/types";
import { quoteCartAction, type CartQuote } from "@/server/actions/checkout";

/** Server-side quote of the current cart; re-fetched when lines or governorate change. */
export function useQuote(lines: CartLine[], governorate?: string | null) {
  const key = JSON.stringify(lines) + "|" + (governorate ?? "");
  const [state, setState] = useState<{ key: string; quote: CartQuote | null } | null>(null);

  useEffect(() => {
    if (lines.length === 0) return;
    let cancelled = false;
    quoteCartAction(lines, governorate).then((quote) => {
      if (!cancelled) setState({ key, quote });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const fresh = state?.key === key;
  return {
    // Keep showing the previous quote while a new one loads (avoids flicker).
    quote: lines.length === 0 ? null : (state?.quote ?? null),
    loading: lines.length > 0 && !fresh,
  };
}
