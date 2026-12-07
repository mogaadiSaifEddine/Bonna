/** "Café El Médina!" -> "cafe-el-medina" (Arabic-only names fall back to a random suffix). */
export function slugify(input: string, maxLength = 48): string {
  const s = input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "");
  return s || `resto-${Math.random().toString(36).slice(2, 8)}`;
}
