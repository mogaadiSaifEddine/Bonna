"use client";

import { useEffect } from "react";

/** In-page popup for an order status change. Closes itself after a few seconds or on tap. */
export function StatusToast({ message, onClose, closeLabel }: { message: string | null; onClose: () => void; closeLabel: string }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onClose, 6000);
    return () => clearTimeout(timer);
  }, [message, onClose]);

  if (!message) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
      <div role="status" aria-live="polite" className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-3 rounded-xl border bg-white px-4 py-3 text-base font-semibold shadow-lg">
        <span>{message}</span>
        <button type="button" onClick={onClose} aria-label={closeLabel} className="grid size-11 place-items-center rounded-md text-xl leading-none opacity-70 hover:opacity-100">
          ×
        </button>
      </div>
    </div>
  );
}
