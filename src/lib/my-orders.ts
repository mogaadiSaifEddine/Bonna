/** Orders placed from this device, per restaurant (browser storage only; no account needed). */
const key = (slug: string) => `bonna-orders:${slug}`;
const MAX = 20;

const UUID = /^[0-9a-f-]{36}$/i;

export function readMyOrderIds(slug: string): string[] {
  try {
    const raw = localStorage.getItem(key(slug));
    const ids = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string" && UUID.test(id)) : [];
  } catch {
    return [];
  }
}

export function rememberOrder(slug: string, orderId: string): void {
  try {
    const ids = [orderId, ...readMyOrderIds(slug).filter((id) => id !== orderId)].slice(0, MAX);
    localStorage.setItem(key(slug), JSON.stringify(ids));
  } catch {
    /* storage unavailable (private mode): the order still exists, the list just won't show it */
  }
}
