"use client";
import { useSyncExternalStore } from "react";
import { cartSchema, lineKey, type CartLine } from "./types";

const KEY = "bonna.cart.v1";
const listeners = new Set<() => void>();
let cache: CartLine[] | null = null;
const EMPTY: CartLine[] = [];

function read(): CartLine[] {
  if (cache) return cache;
  try {
    const parsed = cartSchema.safeParse(JSON.parse(localStorage.getItem(KEY) ?? "[]"));
    cache = parsed.success ? parsed.data : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(lines: CartLine[]) {
  cache = lines;
  localStorage.setItem(KEY, JSON.stringify(lines));
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useCart(): CartLine[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export const cart = {
  add(line: CartLine) {
    const lines = read();
    const k = lineKey(line);
    const existing = lines.find((l) => lineKey(l) === k);
    if (existing) {
      write(lines.map((l) => (lineKey(l) === k ? { ...l, quantity: l.quantity + line.quantity } as CartLine : l)));
    } else write([...lines, line]);
  },
  setQuantity(key: string, quantity: number) {
    write(read().map((l) => (lineKey(l) === key ? ({ ...l, quantity } as CartLine) : l)));
  },
  remove(key: string) {
    write(read().filter((l) => lineKey(l) !== key));
  },
  clear() {
    write([]);
  },
};
