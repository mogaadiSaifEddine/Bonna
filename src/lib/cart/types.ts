import { z } from "zod";

export const cartLineSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("product"),
    productId: z.uuid(),
    slug: z.string().max(120),
    options: z.record(z.string().max(40), z.string().max(40)).default({}),
    quantity: z.number().int().positive().max(100000),
    designMode: z.enum(["we_design", "own_file"]),
  }),
  z.object({
    kind: z.literal("pack"),
    packId: z.uuid(),
    slug: z.string().max(120),
    quantity: z.number().int().positive().max(20),
  }),
]);
export const cartSchema = z.array(cartLineSchema).max(30);

export type CartLine = z.infer<typeof cartLineSchema>;

export function lineKey(l: CartLine): string {
  if (l.kind === "pack") return `pack:${l.packId}`;
  const opts = Object.keys(l.options).sort().map((k) => `${k}=${l.options[k]}`).join("&");
  return `product:${l.productId}:${l.designMode}:${opts}`;
}
