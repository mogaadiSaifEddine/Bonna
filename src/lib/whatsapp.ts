/** Normalizes Tunisian numbers to wa.me format (216XXXXXXXX). */
export function normalizeTnPhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, "").replace(/^00/, "");
  if (/^216\d{8}$/.test(digits)) return digits;
  if (/^\d{8}$/.test(digits)) return `216${digits}`;
  if (/^\d{10,15}$/.test(digits)) return digits; // foreign number with country code
  return null;
}

/** Prefilled WhatsApp link. Without a phone, opens the share picker. */
export function waLink(text: string, phone?: string | null): string {
  const n = phone ? normalizeTnPhone(phone) : null;
  return `https://wa.me/${n ?? ""}?text=${encodeURIComponent(text)}`;
}
