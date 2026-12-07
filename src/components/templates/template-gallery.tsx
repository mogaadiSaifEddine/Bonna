"use client";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { TemplateView } from "./template-types";

/** Visual, keyboard-friendly picker: one radio card per template. */
export function TemplateGallery<T extends TemplateView>({
  items, value, onSelect, preview, meta, label, mineLabel, columns = "grid-cols-2 sm:grid-cols-3",
}: {
  items: T[];
  value: string;
  onSelect: (id: string) => void;
  preview: (t: T) => ReactNode;
  meta?: (t: T) => ReactNode;
  label: string;
  mineLabel: string;
  columns?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("grid gap-2", columns)}>
      {items.map((t) => {
        const on = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onSelect(on ? "" : t.id)}
            className={cn(
              "relative flex flex-col gap-2 rounded-xl border bg-card p-2.5 text-start transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
              on ? "border-primary ring-2 ring-primary/30" : "hover:border-foreground/30",
            )}
          >
            <span className="flex aspect-[5/3] items-center justify-center overflow-hidden rounded-lg bg-muted/60">{preview(t)}</span>
            <span className="min-w-0 space-y-0.5">
              <span className="line-clamp-2 text-sm leading-tight font-medium">{t.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{t.owned ? mineLabel : (meta?.(t) ?? "")}</span>
            </span>
            {on ? <Check className="absolute end-2 top-2 size-4 rounded-full bg-primary p-0.5 text-primary-foreground" aria-hidden /> : null}
          </button>
        );
      })}
    </div>
  );
}
