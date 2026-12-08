"use client";

import { useEffect } from "react";

/**
 * Asks the browser to confirm before leaving or reloading the page while `dirty` is true.
 * Covers closing the tab and typed URLs; in-app navigation needs its own check.
 */
export function useUnsavedGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);
}
