import { BookOpenText, Contact, FileText, Layers, Nfc, QrCode, Smartphone, Sticker } from "lucide-react";
import { publicFileUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";

const ICONS = {
  menu: BookOpenText,
  business_card: Contact,
  qr_stand: QrCode,
  nfc_stand: Nfc,
  sticker: Sticker,
  flyer: FileText,
  digital_menu: Smartphone,
  other: Layers,
} as const;

/** Product image, or a light branded placeholder by category (no network cost). */
export function ProductVisual({
  category,
  imageUploadId,
  alt,
  className,
}: {
  category: keyof typeof ICONS;
  imageUploadId?: string | null;
  alt: string;
  className?: string;
}) {
  if (imageUploadId) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={publicFileUrl(imageUploadId)} alt={alt} loading="lazy" className={cn("aspect-[4/3] w-full object-cover", className)} />
    );
  }
  const Icon = ICONS[category] ?? Layers;
  return (
    <div className={cn("tile-pattern flex aspect-[3/2] w-full items-center justify-center bg-primary p-3", className)}>
      <span className="rounded-2xl bg-background p-4"><Icon className="size-10 text-primary" strokeWidth={1.5} aria-hidden /></span>
    </div>
  );
}
