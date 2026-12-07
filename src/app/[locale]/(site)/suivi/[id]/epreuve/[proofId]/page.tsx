import { and, asc, desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { approvals, orderItems, proofComments, proofs, uploads, users } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { lt } from "@/lib/i18n-text";
import { money } from "@/lib/money";
import { canReviewProof, type ItemDesignStatus } from "@/lib/order-state";
import { revisionFee } from "@/lib/pricing";
import { signedFileUrl } from "@/lib/storage";
import { getOrderAccess } from "@/server/orders";
import { getSetting } from "@/server/settings";
import { ProofViewer } from "./proof-viewer";

export const metadata = { robots: { index: false, follow: false } };

export default async function ProofPage({ params, searchParams }: PageProps<"/[locale]/suivi/[id]/epreuve/[proofId]">) {
  const { locale, id, proofId } = await params;
  const sp = await searchParams;
  setRequestLocale(locale as "fr");
  const token = typeof sp.t === "string" ? sp.t : null;
  const access = await getOrderAccess(id, token);
  if (!access) notFound();

  const [row] = await db
    .select({ proof: proofs, item: orderItems, upload: uploads })
    .from(proofs)
    .innerJoin(orderItems, eq(orderItems.id, proofs.orderItemId))
    .innerJoin(uploads, eq(uploads.id, proofs.uploadId))
    .where(and(eq(proofs.id, proofId), eq(orderItems.orderId, id)))
    .limit(1);
  if (!row) notFound();
  const t = await getTranslations();
  const f = await getFormatter();

  const [versions, comments, [approval], fee] = await Promise.all([
    db.select({ id: proofs.id, version: proofs.version }).from(proofs).where(eq(proofs.orderItemId, row.item.id)).orderBy(desc(proofs.version)),
    db
      .select({ id: proofComments.id, x: proofComments.x, y: proofComments.y, body: proofComments.body, resolved: proofComments.resolved, createdAt: proofComments.createdAt, authorName: users.name, authorRole: users.role })
      .from(proofComments)
      .leftJoin(users, eq(users.id, proofComments.authorId))
      .where(eq(proofComments.proofId, proofId))
      .orderBy(asc(proofComments.createdAt)),
    db.select().from(approvals).where(eq(approvals.proofId, proofId)).limit(1),
    getSetting("extra_revision_fee_millimes"),
  ]);
  const isLatest = versions[0]?.id === proofId;
  // Optional side-by-side with another version of the same item (?compare=<proofId>).
  const compareId = typeof sp.compare === "string" ? sp.compare : null;
  const idx = versions.findIndex((v) => v.id === proofId);
  const defaultOther = versions[idx + 1] ?? null; // the previous version
  const [other] = compareId
    ? await db
        .select({ id: proofs.id, version: proofs.version, uploadId: uploads.id, mime: uploads.mimeType })
        .from(proofs)
        .innerJoin(uploads, eq(uploads.id, proofs.uploadId))
        .where(and(eq(proofs.id, compareId), eq(proofs.orderItemId, row.item.id)))
        .limit(1)
    : [];
  const canReview = access.via !== "staff" && isLatest && canReviewProof(row.item.designStatus as ItemDesignStatus) && access.order.status !== "cancelled";
  const nextFee = revisionFee(row.item.revisionsUsed, row.item.freeRevisions, fee);
  const q = token ? `?t=${token}` : "";

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <Link href={`/suivi/${id}${q}`} className="text-sm text-muted-foreground hover:underline">
        ← {t("tracking.title", { number: access.order.number })}
      </Link>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-bold">
          {lt(row.item.name, locale)} · {t("design.version", { v: row.proof.version })}
        </h1>
        <nav className="flex flex-wrap gap-1 text-sm">
          {versions.map((v) => (
            <Link
              key={v.id}
              href={`/suivi/${id}/epreuve/${v.id}${q}`}
              aria-current={v.id === proofId ? "page" : undefined}
              className={`rounded px-2 py-0.5 ${v.id === proofId ? "bg-primary text-primary-foreground" : "bg-muted"}`}
            >
              v{v.version}
            </Link>
          ))}
        </nav>
      </div>
      {other ? (
        <section className="space-y-2 rounded-xl border p-3" aria-label={t("design.compare")}>
          <div className="flex items-center justify-between gap-2 text-sm">
            <h2 className="font-semibold">{t("design.compare")}</h2>
            <Link href={`/suivi/${id}/epreuve/${proofId}${q}`} className="text-muted-foreground hover:underline">{t("design.closeCompare")}</Link>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[{ v: other.version, uploadId: other.uploadId, mime: other.mime }, { v: row.proof.version, uploadId: row.upload.id, mime: row.upload.mimeType }].map((c) => (
              <figure key={c.v} className="space-y-1 text-center">
                <figcaption className="text-xs font-medium">{t("design.version", { v: c.v })}</figcaption>
                {c.mime === "application/pdf" ? (
                  <object data={signedFileUrl(c.uploadId, 3600)} type="application/pdf" className="h-72 w-full rounded border" aria-label={t("design.version", { v: c.v })} />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- signed private file
                  <img src={signedFileUrl(c.uploadId, 3600)} alt={t("design.version", { v: c.v })} className="w-full rounded border object-contain" />
                )}
              </figure>
            ))}
          </div>
        </section>
      ) : defaultOther ? (
        <Link href={`/suivi/${id}/epreuve/${proofId}?${token ? `t=${token}&` : ""}compare=${defaultOther.id}`} className="inline-block text-sm text-primary hover:underline">
          {t("design.compareWith", { v: defaultOther.version })}
        </Link>
      ) : null}
      {!isLatest && <p className="rounded-md bg-muted p-2 text-sm">{t("design.olderVersion")}</p>}
      {row.proof.note && <p className="rounded-md border-s-4 border-primary bg-primary/5 p-3 text-sm">{row.proof.note}</p>}
      {approval && (
        <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">
          {t("design.approved", { date: f.dateTime(approval.createdAt, { dateStyle: "long", timeStyle: "short" }) })}
        </p>
      )}
      <ProofViewer
        orderId={id}
        proofId={proofId}
        token={token}
        version={row.proof.version}
        src={signedFileUrl(row.upload.id, 3600)}
        isPdf={row.upload.mimeType === "application/pdf"}
        width={row.upload.width ?? 1000}
        height={row.upload.height ?? 1400}
        canComment={!row.proof.lockedAt && isLatest && access.order.status !== "cancelled"}
        canReview={canReview}
        revisionsLeft={Math.max(0, row.item.freeRevisions - row.item.revisionsUsed)}
        nextFeeLabel={nextFee > 0 ? money(nextFee) : null}
        comments={comments.map((c) => ({
          id: c.id,
          x: c.x,
          y: c.y,
          body: c.body,
          resolved: c.resolved,
          author: c.authorRole === "client" ? (c.authorName ?? "") : "Bonna",
          staff: c.authorRole !== "client",
          date: f.dateTime(c.createdAt, { dateStyle: "short", timeStyle: "short" }),
        }))}
      />
    </div>
  );
}
