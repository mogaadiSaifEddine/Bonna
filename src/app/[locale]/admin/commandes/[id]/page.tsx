import { BackLink } from "@/components/ui/back-link";
import { asc, desc, eq, inArray, ne } from "drizzle-orm";
import { ExternalLink, FileDown, MessageCircle, Paperclip, Phone } from "lucide-react";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { StatusBadge } from "@/components/orders/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { designBriefs, orderItems, orderStatusHistory, orders, payments, proofComments, proofs, uploads, users } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { lt } from "@/lib/i18n-text";
import { money } from "@/lib/money";
import { trackingPath } from "@/lib/order-access";
import { availableTransitions, type ItemDesignStatus } from "@/lib/order-state";
import { signedFileUrl } from "@/lib/storage";
import { whatsAppLinkFor } from "@/server/notifications";
import { loadContext } from "@/server/workflow";
import {
  AcceptFileButton,
  AssignDesigner,
  PaymentActions,
  RecordBalanceButton,
  ResolveCommentButton,
  StatusButtons,
  UploadProofForm,
} from "./order-actions";

export default async function AdminOrderPage({ params }: PageProps<"/[locale]/admin/commandes/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireRole(["admin", "designer"], `/admin/commandes/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  if (!order) notFound();
  const t = await getTranslations();
  const f = await getFormatter();

  const [items, history, pays, designers, ctx] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, id)).orderBy(asc(orderItems.position)),
    db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, id)).orderBy(asc(orderStatusHistory.createdAt)),
    db.select().from(payments).where(eq(payments.orderId, id)).orderBy(asc(payments.createdAt)),
    db.select({ id: users.id, name: users.name }).from(users).where(ne(users.role, "client")).orderBy(asc(users.name)),
    db.transaction((tx) => loadContext(tx, order)),
  ]);
  const itemIds = items.map((i) => i.id);
  const [briefs, proofRows] = itemIds.length
    ? await Promise.all([
        db.select().from(designBriefs).where(inArray(designBriefs.orderItemId, itemIds)),
        db.select().from(proofs).where(inArray(proofs.orderItemId, itemIds)).orderBy(desc(proofs.version)),
      ])
    : [[], []];
  const proofIds = proofRows.map((p) => p.id);
  const comments = proofIds.length
    ? await db
        .select({ c: proofComments, author: users.name, role: users.role })
        .from(proofComments)
        .leftJoin(users, eq(users.id, proofComments.authorId))
        .where(inArray(proofComments.proofId, proofIds))
        .orderBy(asc(proofComments.createdAt))
    : [];
  const fileIds = [
    ...briefs.flatMap((b) => [b.logoUploadId, ...b.assetUploadIds]),
    ...items.map((i) => i.printFileUploadId),
    ...pays.map((p) => p.receiptUploadId),
  ].filter((x): x is string => !!x);
  const files = fileIds.length ? await db.select().from(uploads).where(inArray(uploads.id, fileIds)) : [];
  const fileById = new Map(files.map((u) => [u.id, u]));

  const transitions = availableTransitions(order.status, user.role, ctx).filter((s) =>
    ["in_design", "printing", "shipped", "delivered", "completed", "cancelled", "deposit_paid"].includes(s),
  );
  const whatsapp = await whatsAppLinkFor(order, order.status);
  const paid = pays.filter((p) => p.status === "confirmed").reduce((s, p) => s + p.amountMillimes, 0);
  const balanceDue = order.totalMillimes - paid;
  const fileLink = (uploadId: string | null | undefined) => {
    const u = uploadId ? fileById.get(uploadId) : null;
    return u ? (
      <a key={u.id} href={signedFileUrl(u.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
        <Paperclip className="size-3" /> {u.filename}
      </a>
    ) : null;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <BackLink href="/admin/commandes" label={t("adminOrders.title")} />
          <h1 className="mt-1 flex items-center gap-3 text-2xl font-semibold">
            {order.number} <StatusBadge status={order.status} />
          </h1>
          <p className="text-sm text-muted-foreground">{f.dateTime(order.createdAt, { dateStyle: "medium", timeStyle: "short" })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <a href={trackingPath(order.id)} target="_blank" rel="noreferrer"><ExternalLink className="size-4" /> {t("adminOrders.openClientView")}</a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={`/api/orders/${order.id}/production-sheet`} target="_blank" rel="noreferrer"><FileDown className="size-4" /> {t("adminOrders.productionSheet")}</a>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="space-y-2 rounded-xl border p-4 text-sm">
          <h2 className="font-semibold">{t("adminOrders.contact")}</h2>
          <div className="font-medium">{order.contactName}</div>
          <a href={`tel:+${order.contactPhone}`} className="flex items-center gap-1 text-primary" dir="ltr"><Phone className="size-3.5" /> +{order.contactPhone}</a>
          <div className="break-all">{order.contactEmail}</div>
          <div className="text-muted-foreground">{[order.address, order.city, order.governorate].filter(Boolean).join(", ")}</div>
          {order.notes && <p className="rounded bg-muted p-2">{order.notes}</p>}
        </section>
        <section className="space-y-3 rounded-xl border p-4 text-sm">
          <h2 className="font-semibold">{t("adminOrders.actions")}</h2>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">{t("adminOrders.designer")}:</span>
            <AssignDesigner orderId={order.id} current={order.assignedDesignerId} designers={designers} me={user.id} isAdmin={user.role === "admin"} />
          </div>
          <StatusButtons orderId={order.id} transitions={transitions} />
          {order.cancelledReason && <p className="text-destructive">{order.cancelledReason}</p>}
        </section>
        <section className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-sm">
          <h2 className="font-semibold">{t("adminOrders.whatsapp")}</h2>
          <p className="text-muted-foreground">{t("adminOrders.whatsappHint")}</p>
          <Button asChild size="sm" className="bg-emerald-600 hover:bg-emerald-700">
            <a href={whatsapp} target="_blank" rel="noreferrer"><MessageCircle className="size-4" /> {t("adminOrders.whatsapp")}</a>
          </Button>
        </section>
      </div>

      <section className="space-y-4">
        {items.map((it) => {
          const brief = briefs.find((b) => b.orderItemId === it.id);
          const itemProofs = proofRows.filter((p) => p.orderItemId === it.id);
          const canUpload = ["awaiting_brief", "in_design", "proof_sent", "changes_requested"].includes(it.designStatus) && order.status !== "cancelled";
          return (
            <article key={it.id} className={`rounded-xl border p-4 ${it.parentItemId ? "ms-4" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold">{it.quantity} × {lt(it.name, locale)}</h3>
                  {it.options.length > 0 && <p className="text-xs text-muted-foreground">{it.options.map((o) => lt(o.label, locale)).join(" · ")}</p>}
                </div>
                <div className="flex items-center gap-2 text-sm">
                  {it.designMode && <Badge variant="outline">{it.designMode === "we_design" ? t("catalogue.weDesign") : t("catalogue.ownFile")}</Badge>}
                  {it.designStatus !== "not_required" && <Badge variant="secondary">{t(`design.itemStatus.${it.designStatus as ItemDesignStatus}`)}</Badge>}
                  {it.designStatus !== "not_required" && <span className="text-xs text-muted-foreground">{t("adminOrders.revisions", { used: it.revisionsUsed, free: it.freeRevisions })}</span>}
                  {!it.parentItemId && <span className="tabular-nums">{money(it.lineTotalMillimes)}</span>}
                </div>
              </div>

              {it.designMode === "we_design" && (
                <div className="mt-3 rounded-lg bg-muted/50 p-3 text-sm">
                  <div className="mb-1 font-medium">{t("adminOrders.brief")}</div>
                  {brief ? (
                    <dl className="grid gap-1 sm:grid-cols-[140px_1fr]">
                      {brief.businessName && (<><dt className="text-muted-foreground">{t("design.businessName")}</dt><dd>{brief.businessName}</dd></>)}
                      {brief.texts && (<><dt className="text-muted-foreground">{t("design.texts")}</dt><dd className="whitespace-pre-wrap">{brief.texts}</dd></>)}
                      {brief.menuContent && (<><dt className="text-muted-foreground">{t("design.menuContent")}</dt><dd className="max-h-48 overflow-auto whitespace-pre-wrap">{brief.menuContent}</dd></>)}
                      {brief.colors && brief.colors.length > 0 && (
                        <><dt className="text-muted-foreground">{t("design.colors")}</dt>
                        <dd className="flex gap-1">{brief.colors.map((c) => <span key={c} title={c} className="size-5 rounded border" style={{ background: c }} />)}</dd></>
                      )}
                      {brief.style && (<><dt className="text-muted-foreground">{t("design.style")}</dt><dd>{brief.style}</dd></>)}
                      {brief.references && (<><dt className="text-muted-foreground">{t("design.references")}</dt><dd className="whitespace-pre-wrap break-words">{brief.references}</dd></>)}
                      {brief.notes && (<><dt className="text-muted-foreground">{t("design.notes")}</dt><dd className="whitespace-pre-wrap">{brief.notes}</dd></>)}
                      {(brief.logoUploadId || brief.assetUploadIds.length > 0) && (
                        <><dt className="text-muted-foreground">{t("design.assets")}</dt>
                        <dd className="flex flex-wrap gap-2">{fileLink(brief.logoUploadId)}{brief.assetUploadIds.map((a) => fileLink(a))}</dd></>
                      )}
                    </dl>
                  ) : (
                    <p className="text-muted-foreground">{t("adminOrders.noBrief")}</p>
                  )}
                </div>
              )}

              {it.designMode === "own_file" && (
                <div className="mt-3 space-y-2 rounded-lg bg-muted/50 p-3 text-sm">
                  <div className="font-medium">{t("adminOrders.printFile")}</div>
                  {it.printFileUploadId ? (
                    <>
                      {fileLink(it.printFileUploadId)}
                      {it.preflight && (
                        <div className="flex flex-wrap gap-1">
                          {it.preflight.errors.map((e) => <Badge key={e} variant="destructive">{e}</Badge>)}
                          {it.preflight.warnings.map((w) => <Badge key={w} className="bg-amber-100 text-amber-900">{w}</Badge>)}
                          {it.preflight.dpi && <Badge variant="outline">{it.preflight.dpi} DPI</Badge>}
                        </div>
                      )}
                      {it.designStatus !== "approved" && <AcceptFileButton orderId={order.id} itemId={it.id} />}
                    </>
                  ) : (
                    <p className="text-muted-foreground">{t("design.awaitingFile")}</p>
                  )}
                </div>
              )}

              {it.designMode && (
                <div className="mt-3 space-y-3">
                  <div className="text-sm font-medium">{t("adminOrders.proofs")}</div>
                  {itemProofs.length === 0 && <p className="text-sm text-muted-foreground">{t("adminOrders.noProofs")}</p>}
                  {itemProofs.map((p) => {
                    const pc = comments.filter((c) => c.c.proofId === p.id);
                    return (
                      <div key={p.id} className="rounded-lg border p-3 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Link href={`/suivi/${order.id}/epreuve/${p.id}`} className="font-medium text-primary hover:underline">
                            {t("design.version", { v: p.version })}
                          </Link>
                          <span className="text-xs text-muted-foreground">
                            {f.dateTime(p.createdAt, { dateStyle: "short", timeStyle: "short" })}
                            {p.lockedAt && <Badge className="ms-2 bg-emerald-100 text-emerald-800">{t("design.itemStatus.approved")}</Badge>}
                          </span>
                        </div>
                        {pc.length > 0 && (
                          <ul className="mt-2 space-y-1">
                            {pc.map(({ c, author, role }, i) => (
                              <li key={c.id} className={`flex items-start justify-between gap-2 ${c.resolved ? "opacity-60" : ""}`}>
                                <span>
                                  <span className="me-1 text-xs text-muted-foreground">{c.x != null ? `📍${i + 1}` : "•"} {role === "client" ? author : "Bonna"}:</span>
                                  {c.body}
                                </span>
                                <ResolveCommentButton commentId={c.id} resolved={c.resolved} orderId={order.id} />
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                  {canUpload && <UploadProofForm orderId={order.id} itemId={it.id} />}
                </div>
              )}
            </article>
          );
        })}
      </section>

      <section className="rounded-xl border p-4">
        <h2 className="mb-3 font-semibold">{t("adminOrders.payments")}</h2>
        <div className="mb-3 grid gap-1 text-sm sm:grid-cols-4">
          <div>{t("cart.total")}: <span className="font-medium tabular-nums">{money(order.totalMillimes)}</span></div>
          <div>{t("cart.deposit", { percent: order.depositPercent })}: <span className="font-medium tabular-nums">{money(order.depositMillimes)}</span></div>
          <div>{t("design.paid")}: <span className="font-medium tabular-nums">{money(paid)}</span></div>
          <div>{t("design.due")}: <span className="font-medium tabular-nums">{money(Math.max(0, balanceDue))}</span></div>
        </div>
        <ul className="divide-y text-sm">
          {pays.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="space-x-2 rtl:space-x-reverse">
                <span className="font-medium">{t(`adminOrders.paymentType.${p.type}`)}</span>
                <span className="tabular-nums">{money(p.amountMillimes)}</span>
                <span className="text-muted-foreground">{t(`checkout.${p.method}`)}</span>
                <Badge variant={p.status === "confirmed" ? "default" : "secondary"}>{t(`adminOrders.paymentStatus.${p.status}`)}</Badge>
                {p.reference && <span className="text-xs text-muted-foreground">#{p.reference}</span>}
                {fileLink(p.receiptUploadId)}
                {p.note && <span className="text-xs text-destructive">{p.note}</span>}
              </div>
              {user.role === "admin" && ["pending", "submitted"].includes(p.status) && <PaymentActions paymentId={p.id} />}
            </li>
          ))}
        </ul>
        {user.role === "admin" && balanceDue > 0 && ["shipped", "delivered"].includes(order.status) && (
          <div className="mt-3">
            <RecordBalanceButton orderId={order.id} label={t("adminOrders.recordBalance", { amount: money(balanceDue) })} />
          </div>
        )}
      </section>

      <section className="rounded-xl border p-4">
        <h2 className="mb-3 font-semibold">{t("adminOrders.history")}</h2>
        <OrderTimeline history={history} />
      </section>
    </div>
  );
}

export const dynamic = "force-dynamic";
