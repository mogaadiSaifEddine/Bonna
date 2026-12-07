import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { nfcFit } from "@/lib/links";
import { shortUrl, type LinkRow } from "@/server/links";

/**
 * Staff: rows link to the detail page (edit target, QR designer, stats).
 * Owner: read-only rows with direct QR downloads.
 */
export async function LinksTable({ rows, mode, showRestaurant }: { rows: LinkRow[]; mode: "staff" | "owner"; showRestaurant: boolean }) {
  const t = await getTranslations("links");
  if (rows.length === 0) return <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">{t("empty")}</p>;
  return (
    <ul className="divide-y rounded-xl border">
      {rows.map(({ link, restaurantName, total, week }) => {
        const url = shortUrl(link.code);
        const fit = nfcFit(url);
        return (
          <li key={link.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {mode === "staff" ? (
                  <Link href={`/admin/liens/${link.id}`} className="font-medium hover:underline">{link.label || link.code}</Link>
                ) : <span className="font-medium">{link.label || link.code}</span>}
                <Badge variant="secondary">{t(`kinds.${link.kind}`)}</Badge>
                {!link.active ? <Badge variant="outline">{t("inactive")}</Badge> : null}
                {showRestaurant && restaurantName ? <span className="text-xs text-muted-foreground">{restaurantName}</span> : null}
              </div>
              <div className="truncate text-xs text-muted-foreground" dir="ltr">{url} → {link.targetUrl}</div>
              <div className="text-xs text-muted-foreground">{fit.fitsNtag213 ? t("nfc.fits", { bytes: fit.bytes }) : t("nfc.tooLong", { bytes: fit.bytes })}</div>
            </div>
            <div className="text-end text-sm tabular-nums">
              <div className="font-semibold">{week}</div>
              <div className="text-xs text-muted-foreground">{t("scansWeek", { total })}</div>
            </div>
            {mode === "owner" ? (
              <div className="flex gap-2 text-xs">
                <a className="underline" href={`/api/qr/${link.id}?format=png&px=2048&download=1`}>PNG</a>
                <a className="underline" href={`/api/qr/${link.id}?format=svg&download=1`}>SVG</a>
                <a className="underline" href={`/api/qr/${link.id}?format=pdf&download=1`}>PDF</a>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
