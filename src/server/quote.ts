import "server-only";
import type { LocalizedText, OrderItemOptionSnapshot } from "@/db/schema";
import type { CartLine } from "@/lib/cart/types";
import { lineKey } from "@/lib/cart/types";
import { PricingError, resolveSelection } from "@/lib/pricing";
import { getPacksByIds, getProductsByIds, quoteProduct, type FullPack, type FullProduct } from "./catalogue";

export type QuotedLine = {
  key: string;
  line: CartLine;
  ok: boolean;
  error?: string;
  name: LocalizedText;
  optionsSnapshot: OrderItemOptionSnapshot;
  quantity: number;
  unitPriceMillimes: number;
  designFeeMillimes: number;
  lineTotalMillimes: number;
  product?: FullProduct;
  pack?: FullPack;
};

/** Authoritative server-side pricing of a cart (never trust client prices). */
export async function quoteCart(lines: CartLine[]): Promise<{ lines: QuotedLine[]; subtotalMillimes: number; ok: boolean }> {
  const products = await getProductsByIds([...new Set(lines.filter((l) => l.kind === "product").map((l) => l.productId))]);
  const packs = await getPacksByIds([...new Set(lines.filter((l) => l.kind === "pack").map((l) => l.packId))]);

  const out: QuotedLine[] = lines.map((line) => {
    const base = { key: lineKey(line), line, optionsSnapshot: [] as OrderItemOptionSnapshot, quantity: line.quantity, unitPriceMillimes: 0, designFeeMillimes: 0, lineTotalMillimes: 0 };
    if (line.kind === "pack") {
      const pack = packs.find((p) => p.id === line.packId);
      if (!pack || !pack.active) return { ...base, ok: false, error: "unavailable", name: { fr: line.slug } };
      return { ...base, ok: true, name: pack.name, pack, unitPriceMillimes: pack.priceMillimes, lineTotalMillimes: pack.priceMillimes * line.quantity };
    }
    const product = products.find((p) => p.id === line.productId);
    if (!product || !product.active) return { ...base, ok: false, error: "unavailable", name: { fr: line.slug } };
    if (line.designMode === "own_file" && !product.allowOwnFile) {
      return { ...base, ok: false, error: "own_file_not_allowed", name: product.name, product };
    }
    try {
      const q = quoteProduct(product, line.options, line.quantity, line.designMode);
      const selected = resolveSelection(product.options, line.options);
      const snapshot = selected.map((o) => {
        const row = product.options.find((r) => r.group === o.group && r.code === o.code)!;
        return { group: o.group, code: o.code, label: row.label };
      });
      return {
        ...base,
        ok: true,
        name: product.name,
        product,
        optionsSnapshot: snapshot,
        unitPriceMillimes: q.unitPriceMillimes,
        designFeeMillimes: q.designFeeMillimes,
        lineTotalMillimes: q.lineTotalMillimes,
      };
    } catch (e) {
      return { ...base, ok: false, error: e instanceof PricingError ? e.code : "invalid", name: product.name, product };
    }
  });
  return {
    lines: out,
    subtotalMillimes: out.filter((l) => l.ok).reduce((s, l) => s + l.lineTotalMillimes, 0),
    ok: out.length > 0 && out.every((l) => l.ok),
  };
}
