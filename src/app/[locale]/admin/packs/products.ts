import type { PackProduct } from "@/components/admin/catalogue/pack-editor";
import { listProducts } from "@/server/catalogue";

export async function packProducts(): Promise<PackProduct[]> {
  const rows = await listProducts({ includeInactive: true });
  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    groups: [...new Set(p.options.map((o) => o.group))].map((g) => ({
      group: g,
      options: p.options.filter((o) => o.group === g).map((o) => ({ code: o.code, label: o.label, isDefault: o.isDefault })),
    })),
  }));
}
