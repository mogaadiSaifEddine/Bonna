"use client";
import {
  BarChart3, Boxes, ScrollText, Building2, CalendarClock, LayoutDashboard, Link2, Package, Settings, ShoppingCart, Truck, Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { Role } from "@/lib/auth/session";

const ITEMS = [
  { href: "/admin", key: "dashboard", icon: LayoutDashboard, roles: ["admin", "designer"] },
  { href: "/admin/commandes", key: "orders", icon: ShoppingCart, roles: ["admin", "designer"] },
  { href: "/admin/restaurants", key: "restaurants", icon: Building2, roles: ["admin", "designer"] },
  { href: "/admin/liens", key: "links", icon: Link2, roles: ["admin", "designer"] },
  { href: "/admin/produits", key: "products", icon: Package, roles: ["admin"] },
  { href: "/admin/packs", key: "packs", icon: Boxes, roles: ["admin"] },
  { href: "/admin/clients", key: "clients", icon: Users, roles: ["admin"] },
  { href: "/admin/abonnements", key: "subscriptions", icon: CalendarClock, roles: ["admin"] },
  { href: "/admin/livraison", key: "delivery", icon: Truck, roles: ["admin"] },
  { href: "/admin/rapports", key: "reports", icon: BarChart3, roles: ["admin"] },
  { href: "/admin/journal", key: "audit", icon: ScrollText, roles: ["admin"] },
  { href: "/admin/parametres", key: "settings", icon: Settings, roles: ["admin"] },
] as const;

export function AdminNav({ role }: { role: Role }) {
  const t = useTranslations("admin");
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:overflow-visible">
      {ITEMS.filter((i) => (i.roles as readonly string[]).includes(role)).map(({ href, key, icon: Icon }) => {
        const active = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-2.5 rounded-full px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors",
              active ? "bg-accent text-accent-foreground" : "text-white/80 hover:bg-white/10 hover:text-white",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
}
