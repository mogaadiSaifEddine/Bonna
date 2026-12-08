import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";

/** "Back to list" link: an arrow that flips in right-to-left layouts, with a 44px touch target. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:underline">
      <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
      {label}
    </Link>
  );
}
