import { AtSign, Link2, Music2, Star, ThumbsUp, UtensilsCrossed, Wifi } from "lucide-react";
import type { LinkKind } from "@/lib/links";

const ICONS = { menu: UtensilsCrossed, review: Star, wifi: Wifi, instagram: AtSign, facebook: ThumbsUp, tiktok: Music2, url: Link2 } as const;

export function KindIcon({ kind, className = "size-8" }: { kind: LinkKind; className?: string }) {
  const Icon = ICONS[kind] ?? Link2;
  return <Icon className={`${className} text-primary`} aria-hidden />;
}
