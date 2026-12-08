/** "Often ordered with" add-ons: which items to suggest, and when to prompt. Pure. */
import { OPTION_LIMITS } from "@/lib/menu-options";

type SourceItem = { id: string; categoryId: string; suggestedItemIds: readonly string[] };

/**
 * Suggestions for one item: its own list first; when it has none, items of the categories
 * marked as default suggestion (never from the item's own category: no drink after a drink).
 * Only orderable items, never the item itself, at most `limit`.
 */
export function suggestionsFor(
  item: SourceItem,
  ctx: { orderable: ReadonlySet<string>; defaultItems: readonly { id: string; categoryId: string }[] },
  limit: number = OPTION_LIMITS.maxSuggestions,
): string[] {
  const own = [...new Set(item.suggestedItemIds)].filter((id) => id !== item.id && ctx.orderable.has(id));
  if (item.suggestedItemIds.length > 0) return own.slice(0, limit);
  return ctx.defaultItems
    .filter((d) => d.categoryId !== item.categoryId && d.id !== item.id && ctx.orderable.has(d.id))
    .map((d) => d.id)
    .slice(0, limit);
}

/**
 * Candidates to prompt right after `sourceId` was added: nothing if this item already
 * prompted in this session (don't nag), otherwise its suggestions not already in the cart.
 */
export function promptCandidates(
  sourceId: string,
  map: Readonly<Record<string, readonly string[]>>,
  inCart: ReadonlySet<string>,
  prompted: ReadonlySet<string>,
): string[] {
  if (prompted.has(sourceId)) return [];
  return (map[sourceId] ?? []).filter((id) => !inCart.has(id));
}
