import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import sharp from "sharp";
import { db } from "@/db";
import { deliveryZones, orderItems, orders, products, proofs, uploads } from "@/db/schema";
import { appUrl } from "@/lib/env";
import { formatTND } from "@/lib/money";
import { qrPng } from "@/lib/qr";
import { storage } from "@/lib/storage";
import fr from "@/messages/fr.json";

const A4: [number, number] = [595.28, 841.89];
const M = 40;
const GREY = rgb(0.4, 0.4, 0.4);

/** Standard PDF fonts only cover WinAnsi: anything else becomes "?" (full text stays in the back-office). */
function safe(font: PDFFont, text: string) {
  let out = "";
  for (const ch of text.normalize("NFC")) {
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      out += "?";
    }
  }
  return out;
}

async function previewImage(pdf: PDFDocument, uploadId: string | null) {
  if (!uploadId) return null;
  const [up] = await db.select().from(uploads).where(eq(uploads.id, uploadId)).limit(1);
  const file = up ? await storage().get(up.storageKey) : null;
  if (!file) return null;
  if (file.contentType === "application/pdf") {
    const src = await PDFDocument.load(file.data, { ignoreEncryption: true });
    const [page] = await pdf.embedPdf(src, [0]);
    return { kind: "pdf" as const, page, filename: up!.filename };
  }
  const png = await sharp(file.data).resize(600, 600, { fit: "inside" }).png().toBuffer();
  return { kind: "img" as const, image: await pdf.embedPng(png), filename: up!.filename };
}

/** A4 work order for the print shop: specs, approved file preview, delivery. */
export async function productionSheet(orderId: string): Promise<Uint8Array | null> {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) return null;
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId)).orderBy(asc(orderItems.position));
  const prodIds = items.map((i) => i.productId).filter((x): x is string => !!x);
  const [prods, zone, approved] = await Promise.all([
    prodIds.length ? db.select().from(products).where(inArray(products.id, prodIds)) : [],
    db.select().from(deliveryZones).where(eq(deliveryZones.code, order.governorate)).limit(1),
    items.some((i) => i.approvedProofId)
      ? db.select().from(proofs).where(inArray(proofs.id, items.map((i) => i.approvedProofId).filter((x): x is string => !!x)))
      : [],
  ]);

  const pdf = await PDFDocument.create();
  pdf.setTitle(`Fiche de production ${order.number}`);
  pdf.setCreator("Bonna");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page: PDFPage = pdf.addPage(A4);
  let y = A4[1] - M;

  const text = (s: string, x: number, size = 10, f = font, color = rgb(0, 0, 0)) => page.drawText(safe(f, s), { x, y, size, font: f, color });
  const line = () => page.drawLine({ start: { x: M, y }, end: { x: A4[0] - M, y }, thickness: 0.5, color: rgb(0.8, 0.8, 0.8) });
  const newPageIfNeeded = (need: number) => {
    if (y - need < M) {
      page = pdf.addPage(A4);
      y = A4[1] - M;
    }
  };

  // Header + QR to the back-office order.
  const qr = await pdf.embedPng(await qrPng(`${appUrl()}/admin/commandes/${order.id}`, { fg: "#000000", bg: "#ffffff" }, 300));
  page.drawImage(qr, { x: A4[0] - M - 70, y: y - 62, width: 70, height: 70 });
  text("BONNA — Fiche de production", M, 16, bold);
  y -= 22;
  text(`Commande ${order.number}`, M, 13, bold);
  y -= 16;
  const fmt = new Intl.DateTimeFormat("fr-TN", { timeZone: "Africa/Tunis", dateStyle: "medium", timeStyle: "short" });
  text(`Créée le ${fmt.format(order.createdAt)} · Statut : ${fr.status[order.status]}${order.approvedAt ? ` · Approuvée le ${fmt.format(order.approvedAt)}` : ""}`, M, 9, font, GREY);
  y -= 30;
  line();
  y -= 16;

  text("Livraison", M, 11, bold);
  y -= 14;
  for (const l of [
    `${order.contactName} · ${order.contactPhone}`,
    [order.address, order.city, zone[0]?.name.fr ?? order.governorate].filter(Boolean).join(", "),
    order.notes ? `Note : ${order.notes}` : "",
  ].filter(Boolean)) {
    text(l, M, 10);
    y -= 13;
  }
  y -= 8;
  line();
  y -= 18;

  const parents = new Map(items.filter((i) => i.packId && !i.parentItemId).map((i) => [i.id, i]));
  const printable = items.filter((i) => !(i.packId && !i.parentItemId)); // pack lines are containers
  for (const [n, it] of printable.entries()) {
    const product = prods.find((p) => p.id === it.productId);
    const proof = approved.find((p) => p.id === it.approvedProofId);
    const preview = await previewImage(pdf, proof?.uploadId ?? it.printFileUploadId);
    newPageIfNeeded(210);
    const top = y;

    text(`${n + 1}. ${it.name.fr ?? Object.values(it.name)[0] ?? ""}`, M, 12, bold);
    y -= 15;
    const parent = it.parentItemId ? parents.get(it.parentItemId) : null;
    if (parent) {
      text(`Pack : ${parent.name.fr ?? ""}`, M, 9, font, GREY);
      y -= 13;
    }
    const specs = { ...(product?.specs ?? {}) };
    const rows: [string, string][] = [
      ["Quantité", String(it.quantity)],
      ...(it.options.length ? [["Options", it.options.map((o) => o.label.fr ?? o.code).join(" · ")] as [string, string]] : []),
      ["Format", specs.widthMm && specs.heightMm ? `${specs.widthMm} × ${specs.heightMm} mm` : "—"],
      ["Fond perdu", specs.bleedMm != null ? `${specs.bleedMm} mm` : "—"],
      ...(specs.material ? [["Support", specs.material] as [string, string]] : []),
      ["Fichier", proof ? `Épreuve v${proof.version} approuvée${preview ? ` (${preview.filename})` : ""}` : it.printFileUploadId ? `Fichier client${preview ? ` (${preview.filename})` : ""}` : "En attente"],
      ["Montant ligne", formatTND(it.lineTotalMillimes)],
    ];
    for (const [k, v] of rows) {
      text(`${k} :`, M + 8, 9, bold);
      text(v, M + 100, 9);
      y -= 13;
    }
    if (it.preflight?.warnings.length) {
      text(`Pré-contrôle : ${it.preflight.warnings.join(", ")}`, M + 8, 8, font, rgb(0.7, 0.3, 0));
      y -= 12;
    }

    // Preview on the right, within 160 × 190 pt.
    if (preview) {
      const box = { w: 160, h: 190 };
      const x0 = A4[0] - M - box.w;
      const dims = preview.kind === "pdf" ? preview.page.scale(1) : preview.image.scale(1);
      const s = Math.min(box.w / dims.width, box.h / dims.height);
      const w = dims.width * s, h = dims.height * s;
      const opts = { x: x0 + (box.w - w) / 2, y: top - h, width: w, height: h };
      if (preview.kind === "pdf") page.drawPage(preview.page, opts);
      else page.drawImage(preview.image, opts);
      page.drawRectangle({ ...opts, borderColor: rgb(0.8, 0.8, 0.8), borderWidth: 0.5 });
      y = Math.min(y, top - h);
    }
    y -= 14;
    line();
    y -= 18;
  }

  newPageIfNeeded(60);
  text("Contrôle qualité :  [ ] couleurs   [ ] coupe   [ ] quantité   [ ] emballage", M, 9);
  y -= 16;
  text("Imprimé par : ______________________    Date : ____/____/______", M, 9);
  return pdf.save();
}
