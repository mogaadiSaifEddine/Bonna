"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Tunisian dinar amount typed as "12,500" (LTR, with a DT suffix).
 * `invalid` marks the field; `error` also shows the message under it and links it with aria-describedby.
 */
export function PriceInput({
  id,
  label,
  value,
  onChange,
  invalid,
  error,
  className,
}: {
  id: string;
  label?: string;
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  error?: string;
  className?: string;
}) {
  const errId = `${id}-error`;
  const isInvalid = invalid || !!error;
  return (
    <div className={`space-y-1.5 ${className ?? ""}`}>
      {label ? <Label htmlFor={id}>{label}</Label> : null}
      <div className="relative" dir="ltr">
        <Input
          id={id}
          inputMode="decimal"
          placeholder="0,000"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="pe-10"
          aria-invalid={isInvalid || undefined}
          aria-describedby={error ? errId : undefined}
        />
        <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-xs text-muted-foreground">DT</span>
      </div>
      {error ? <p id={errId} className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
