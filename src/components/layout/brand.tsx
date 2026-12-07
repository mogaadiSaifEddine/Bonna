import { cn } from "@/lib/utils";

/** Eight-point star (khatem), the Bonna mark. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <rect x="6" y="6" width="20" height="20" rx="2" className="fill-primary" />
      <rect x="6" y="6" width="20" height="20" rx="2" transform="rotate(45 16 16)" className="fill-primary" />
      <circle cx="16" cy="16" r="4.5" className="fill-accent" />
    </svg>
  );
}
