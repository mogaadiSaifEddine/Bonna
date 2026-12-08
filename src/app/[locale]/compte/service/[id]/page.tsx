import { setRequestLocale } from "next-intl/server";
import { OrdersPanel } from "@/components/orders/pages";
import { loadTeamPage } from "@/components/team/pages";
import { requireUser } from "@/lib/auth/session";

export const metadata = { robots: { index: false } };

export default async function TeamBoardPage({ params }: PageProps<"/[locale]/compte/service/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale as "fr");
  const user = await requireUser(`/compte/service/${id}`);
  return <OrdersPanel data={await loadTeamPage(user, id, "board")} />;
}
