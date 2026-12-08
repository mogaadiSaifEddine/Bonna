"use client";

import { useLocale, useTranslations } from "next-intl";
import { createContext, useContext, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";

type PrintCtx = {
  orderTicket: (orderId: string, type: "kitchen" | "cashier", autoPrint?: boolean) => void;
  tabTicket: (sessionId: string) => void;
  /** Called when staff accept an order: opens the kitchen print dialog if the restaurant asked for it. */
  onAccepted: (orderId: string) => void;
};

const Ctx = createContext<PrintCtx | null>(null);

/** Null outside the provider: print buttons then render nothing. */
export const useTicketPrint = () => useContext(Ctx);

/** Ticket printing for the staff board. Tickets open in a new tab (print-optimized HTML). */
export function TicketPrintProvider({ restaurantId, autoPrintKitchen, children }: { restaurantId: string; autoPrintKitchen: boolean; children: React.ReactNode }) {
  const locale = useLocale();
  const t = useTranslations("tickets");
  const value = useMemo<PrintCtx>(() => {
    // Must run inside the click handler, or the browser blocks the new tab.
    const open = (path: string, autoPrint: boolean) => {
      const q = new URLSearchParams({ locale, ...(autoPrint ? { print: "1" } : {}) });
      const w = window.open(`/api/restaurants/${restaurantId}/tickets/${path}${path.includes("?") ? "&" : "?"}${q}`, "_blank");
      if (!w) toast.error(t("popupBlocked"));
    };
    return {
      orderTicket: (orderId, type, autoPrint = true) => open(`orders/${orderId}?type=${type}`, autoPrint),
      tabTicket: (sessionId) => open(`tabs/${sessionId}`, true),
      onAccepted: (orderId) => {
        if (autoPrintKitchen) open(`orders/${orderId}?type=kitchen`, true);
      },
    };
  }, [restaurantId, autoPrintKitchen, locale, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** "Print" menu on an order card: kitchen ticket or cashier slip. */
export function OrderPrintMenu({ orderId, seq }: { orderId: string; seq: number }) {
  const t = useTranslations("tickets");
  const print = useTicketPrint();
  if (!print) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="lg" variant="outline" aria-label={t("printOrder", { seq })}>
          🖨 {t("printShort")}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem className="min-h-11 text-base" onSelect={() => print.orderTicket(orderId, "kitchen")}>{t("kitchenTicket")}</DropdownMenuItem>
        <DropdownMenuItem className="min-h-11 text-base" onSelect={() => print.orderTicket(orderId, "cashier")}>{t("cashierTicket")}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** "Print bill slip" on a table tab card. */
export function TabPrintButton({ sessionId, tableLabel }: { sessionId: string; tableLabel: string }) {
  const t = useTranslations("tickets");
  const print = useTicketPrint();
  if (!print) return null;
  return (
    <Button size="lg" variant="outline" className="w-full" aria-label={t("printTab", { label: tableLabel })} onClick={() => print.tabTicket(sessionId)}>
      🖨 {t("cashierTicket")}
    </Button>
  );
}

/** Date range CSV export of orders (bookkeeping). */
export function OrdersExport({ restaurantId, today }: { restaurantId: string; today: string }) {
  const t = useTranslations("tickets");
  const locale = useLocale();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const href = `/api/restaurants/${restaurantId}/orders-export?${new URLSearchParams({ from, to, locale })}`;
  return (
    <section className="space-y-3 rounded-xl border p-4">
      <h2 className="text-lg font-semibold">{t("exportTitle")}</h2>
      <p className="text-sm text-muted-foreground">{t("exportHint")}</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">
          {t("from")}
          <Input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="w-44" />
        </label>
        <label className="grid gap-1 text-sm">
          {t("to")}
          <Input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="w-44" />
        </label>
        <Button asChild size="lg" variant="outline">
          <a href={href} download>{t("exportCsv")}</a>
        </Button>
      </div>
    </section>
  );
}
