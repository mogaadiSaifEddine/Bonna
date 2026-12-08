import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { aiUsage } from "@/db/schema";
import { db } from "@/db";
import { env } from "@/lib/env";
import { outputSchema, type CallModel, type MenuSnapshot, type Usage } from "@/lib/menu-translate";
import { listSpecials } from "@/server/menu-content";
import { getMenuTree, type Restaurant } from "@/server/menus";

/** The feature is hidden when no API key is configured. */
export const aiTranslateEnabled = () => !!env().ANTHROPIC_API_KEY;

export const translateModel = () => env().MENU_TRANSLATE_MODEL;

let client: Anthropic | undefined;
function anthropic() {
  // 60 s per request; the SDK retries 429 / 5xx / timeouts twice by itself.
  client ??= new Anthropic({ apiKey: env().ANTHROPIC_API_KEY, timeout: 60_000, maxRetries: 2 });
  return client;
}

const format = zodOutputFormat(outputSchema);

/** Real model call: structured JSON output (schema enforced by the API, re-validated by the caller). */
export const claudeCallModel: CallModel = async ({ system, user, maxTokens }) => {
  const res = await anthropic().messages.create({
    model: translateModel(),
    max_tokens: maxTokens,
    system,
    messages: [{ role: "user", content: user }],
    // Translation is a routine task: keep thinking (and its tokens) to a minimum.
    output_config: { effort: "low", format },
  });
  let output: unknown = null;
  if (res.stop_reason !== "refusal") {
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    try {
      output = text ? JSON.parse(text) : null;
    } catch {
      output = null; // truncated (max_tokens) or malformed: the chunk is retried smaller or dropped
    }
  }
  return { output, inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens, stopReason: res.stop_reason };
};

/** Everything translatable for one restaurant (menu tree, tagline, about text, daily specials). */
export async function loadSnapshot(restaurant: Restaurant, menuId: string): Promise<MenuSnapshot> {
  const [tree, specials] = await Promise.all([getMenuTree(menuId), listSpecials(restaurant.id)]);
  return {
    restaurantName: restaurant.name,
    categories: tree.map((c) => ({ id: c.id, t: c.t, items: c.items.map((i) => ({ id: i.id, t: i.t })) })),
    tagline: restaurant.tagline ?? null,
    about: restaurant.about?.text ?? null,
    specials: specials.map((s) => ({ id: s.id, name: s.name, description: s.description ?? null })),
  };
}

/** Token accounting, one row per run. Never throws. */
export async function logAiUsage(row: { restaurantId: string; userId: string; feature: string; usage: Usage; status: string }) {
  try {
    await db.insert(aiUsage).values({
      restaurantId: row.restaurantId,
      userId: row.userId,
      feature: row.feature,
      model: translateModel(),
      requests: row.usage.requests,
      inputTokens: row.usage.inputTokens,
      outputTokens: row.usage.outputTokens,
      status: row.status.slice(0, 60),
    });
  } catch (e) {
    console.error("ai usage log failed", e);
  }
}
