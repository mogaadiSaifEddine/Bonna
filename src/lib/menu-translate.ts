/**
 * AI menu translation: pure logic (no DB, no network) so it can be unit-tested.
 *
 * Flow: snapshot of the menu → translation units (one per translatable string) → jobs (unit × target
 * languages that need it) → chunks (bounded size) → model call per chunk (structured JSON keyed by
 * short ids, validated with zod) → proposals → review rows. Nothing is saved here.
 */
import { z } from "zod";
import { menuLocales, type MenuLocale } from "@/i18n/routing";

export type TranslateMode = "missing" | "overwrite";

export type UnitKind =
  | "category.name" | "category.description"
  | "item.name" | "item.description"
  | "special.name" | "special.description"
  | "tagline" | "about";

/** Max stored length per field (mirrors the validation of the manual editors). */
export const MAX_LEN: Record<UnitKind, number> = {
  "category.name": 120,
  "category.description": 500,
  "item.name": 120,
  "item.description": 500,
  "special.name": 120,
  "special.description": 400,
  tagline: 140,
  about: 1500,
};

type Text = Partial<Record<string, string | null | undefined>>;
type Tr = Partial<Record<string, { name: string; description?: string | null } | undefined>>;

export type MenuSnapshot = {
  restaurantName: string;
  categories: { id: string; t: Tr; items: { id: string; t: Tr }[] }[];
  tagline: Text | null;
  about: Text | null;
  specials: { id: string; name: Text; description: Text | null }[];
};

export type Unit = {
  /** Stable key: "item:<uuid>:name", "special:<uuid>:description", "tagline", "about"… */
  key: string;
  kind: UnitKind;
  /** All existing values by language. */
  values: Partial<Record<string, string>>;
  /** Short hint for the model and the reviewer (e.g. the dish name for a description). */
  context?: string;
  /** Group label for the review table (category/item/special name, in the best available language). */
  label: string;
};

export type Job = { unit: Unit; source: string; targets: MenuLocale[] };
export type Proposal = { key: string; lang: MenuLocale; text: string };
export type Usage = { requests: number; inputTokens: number; outputTokens: number };

const clean = (s: string | null | undefined) => (s ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
const pick = (vals: Partial<Record<string, string>>, lang: string) => vals[lang] || Object.values(vals).find(Boolean) || "";

export const isMenuLocale = (l: string): l is MenuLocale => (menuLocales as readonly string[]).includes(l);

/** One unit per translatable string of the menu. */
export function collectUnits(s: MenuSnapshot, labelLang: string): Unit[] {
  const units: Unit[] = [];
  const fromTr = (t: Tr, field: "name" | "description") =>
    Object.fromEntries(
      Object.entries(t).map(([l, v]) => [l, clean(field === "name" ? v?.name : v?.description)]).filter(([, v]) => v),
    ) as Partial<Record<string, string>>;
  const fromText = (t: Text | null) =>
    Object.fromEntries(Object.entries(t ?? {}).map(([l, v]) => [l, clean(v)]).filter(([, v]) => v)) as Partial<Record<string, string>>;

  if (s.tagline) units.push({ key: "tagline", kind: "tagline", values: fromText(s.tagline), label: s.restaurantName });
  if (s.about) units.push({ key: "about", kind: "about", values: fromText(s.about), label: s.restaurantName });
  for (const c of s.categories) {
    const cName = fromTr(c.t, "name");
    const label = pick(cName, labelLang);
    units.push({ key: `category:${c.id}:name`, kind: "category.name", values: cName, label });
    units.push({ key: `category:${c.id}:description`, kind: "category.description", values: fromTr(c.t, "description"), label, context: label });
    for (const it of c.items) {
      const iName = fromTr(it.t, "name");
      const iLabel = pick(iName, labelLang);
      units.push({ key: `item:${it.id}:name`, kind: "item.name", values: iName, label: iLabel, context: label || undefined });
      units.push({ key: `item:${it.id}:description`, kind: "item.description", values: fromTr(it.t, "description"), label: iLabel, context: iLabel });
    }
  }
  for (const sp of s.specials) {
    const sName = fromText(sp.name);
    const label = pick(sName, labelLang);
    units.push({ key: `special:${sp.id}:name`, kind: "special.name", values: sName, label });
    units.push({ key: `special:${sp.id}:description`, kind: "special.description", values: fromText(sp.description), label, context: label });
  }
  return units;
}

/** Which (unit, languages) need a translation from `source`. */
export function planJobs(units: Unit[], source: string, targets: readonly MenuLocale[], mode: TranslateMode): Job[] {
  const jobs: Job[] = [];
  for (const unit of units) {
    const src = unit.values[source];
    if (!src) continue;
    const need = targets.filter((l) => l !== source && (mode === "overwrite" || !unit.values[l]));
    if (need.length) jobs.push({ unit, source: src, targets: need });
  }
  return jobs;
}

export type ChunkLimits = { maxChars: number; maxEntries: number };
/** Output size is roughly source length × number of targets: keep each request well under the token cap. */
export const DEFAULT_LIMITS: ChunkLimits = { maxChars: 9000, maxEntries: 60 };

export function chunkJobs(jobs: Job[], limits: ChunkLimits = DEFAULT_LIMITS): Job[][] {
  const chunks: Job[][] = [];
  let cur: Job[] = [];
  let size = 0;
  for (const j of jobs) {
    const cost = j.source.length * j.targets.length;
    if (cur.length && (size + cost > limits.maxChars || cur.length >= limits.maxEntries)) {
      chunks.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(j);
    size += cost;
  }
  if (cur.length) chunks.push(cur);
  return chunks;
}

/* ------------------------------ model contract ----------------------------- */

/** Structured output the model must return (enforced by the API, validated again here). */
export const outputSchema = z.object({
  translations: z.array(z.object({ id: z.string(), lang: z.string(), text: z.string() })),
});
export type ModelOutput = z.infer<typeof outputSchema>;

export const LANGUAGE_LABELS: Record<MenuLocale, string> = {
  fr: "French", ar: "Arabic (Modern Standard Arabic)", en: "English", de: "German", it: "Italian", ru: "Russian",
};

export const SYSTEM_PROMPT = `You translate restaurant menus for Bonna, a digital QR-menu service for restaurants and cafés in Tunisia.

Context: Tunisian cuisine and café culture (Mediterranean, North African, French and Italian influences). Diners are locals and tourists.

Rules:
- Translate each entry from the source language into every language listed in that entry's "targets". Return one item per (id, lang) pair, using the exact "id" given.
- Tunisian and Maghrebi dish names are proper names: keep them transliterated, not translated (e.g. Lablabi, Kafteji, Brik, Ojja, Mloukhia, Kosksi/Couscous, Chakchouka, Makroudh, Bambalouni, Fricassé, Mechouia, Slata Tounsia, Chorba, Merguez, Harissa, Bsissa, Assida). Use the usual spelling for the target script: Latin transliteration for Latin-script languages, Cyrillic for Russian, Arabic script for Arabic (e.g. لبلابي، كفتاجي، بريك، عجة، ملوخية). International dishes keep their common name in the target language (Pizza, Tiramisu, Cappuccino, Escalope).
- For a description ("kind" ending in ".description") whose dish has such a proper name, you may add a very short gloss of what it is when the source does not already explain it (a few words, e.g. "chickpea soup with cumin and harissa"). Never invent ingredients, prices, quantities, allergens or claims that are not in the source.
- Arabic: Modern Standard Arabic suitable for a printed menu, short and natural, no diacritics except where needed for clarity. Do not use Tunisian dialect.
- Keep the register of a menu: concise, appetising, no marketing exaggeration. Keep numbers, units, sizes (e.g. "33 cl", "x2") and emojis as they are. Keep capitalisation style (titles stay title-like).
- "context" is only a hint (category or dish the text belongs to); do not translate it.
- If an entry is already a proper name or a brand that should not change (e.g. "Coca-Cola"), return it unchanged (transliterated for Arabic or Russian if usual).
- Respect each entry's "max" length in characters.`;

export function buildUserMessage(chunk: Job[], sourceLang: MenuLocale, restaurantName: string): string {
  const entries = chunk.map((j, i) => ({
    id: String(i + 1),
    kind: j.unit.kind,
    ...(j.unit.context ? { context: j.unit.context } : {}),
    text: j.source,
    targets: j.targets,
    max: MAX_LEN[j.unit.kind],
  }));
  const langs = [...new Set(chunk.flatMap((j) => j.targets))].map((l) => `${l} = ${LANGUAGE_LABELS[l]}`).join(", ");
  return [
    `Restaurant: ${restaurantName}`,
    `Source language: ${sourceLang} (${LANGUAGE_LABELS[sourceLang]})`,
    `Target languages: ${langs}`,
    "Entries (JSON):",
    JSON.stringify(entries),
  ].join("\n");
}

/** Validates the model output against the chunk: unknown ids / languages and empty texts are dropped. */
export function acceptOutput(chunk: Job[], raw: unknown): Proposal[] {
  const parsed = outputSchema.safeParse(raw);
  if (!parsed.success) return [];
  const seen = new Set<string>();
  const out: Proposal[] = [];
  for (const t of parsed.data.translations) {
    const job = chunk[Number(t.id) - 1];
    if (!job || !/^\d+$/.test(t.id)) continue;
    const lang = t.lang.trim().toLowerCase();
    if (!isMenuLocale(lang) || !job.targets.includes(lang)) continue;
    const dedupe = `${t.id}|${lang}`;
    if (seen.has(dedupe)) continue;
    let text = clean(t.text).replace(/\s*\n\s*/g, job.unit.kind === "about" || job.unit.kind.endsWith(".description") ? "\n" : " ");
    const max = MAX_LEN[job.unit.kind];
    if (text.length > max) text = text.slice(0, max).replace(/\s+\S*$/, "").trim() || text.slice(0, max);
    if (!text) continue;
    seen.add(dedupe);
    out.push({ key: job.unit.key, lang, text });
  }
  return out;
}

/* ------------------------------- orchestration ----------------------------- */

export type ModelRequest = { system: string; user: string; maxTokens: number };
export type ModelResponse = {
  output: unknown | null;
  inputTokens: number;
  outputTokens: number;
  /** "end_turn", "max_tokens", "refusal"… */
  stopReason: string | null;
};
export type CallModel = (req: ModelRequest) => Promise<ModelResponse>;

export type RunResult = { proposals: Proposal[]; usage: Usage; failedChunks: number; refused: boolean };

/** Hard cap on output tokens per request (thinking included). */
export const MAX_OUTPUT_TOKENS = 12_000;

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/**
 * Translates every chunk (a few in parallel). A chunk cut by the token cap is split in two and retried once;
 * a failing chunk does not fail the whole run (its rows are simply missing from the review).
 */
export async function translateChunks(
  chunks: Job[][],
  sourceLang: MenuLocale,
  restaurantName: string,
  callModel: CallModel,
  opts: { concurrency?: number; maxTokens?: number } = {},
): Promise<RunResult> {
  const usage: Usage = { requests: 0, inputTokens: 0, outputTokens: 0 };
  let failedChunks = 0;
  let refused = false;

  const run = async (chunk: Job[], canSplit: boolean): Promise<Proposal[]> => {
    let res: ModelResponse;
    try {
      res = await callModel({ system: SYSTEM_PROMPT, user: buildUserMessage(chunk, sourceLang, restaurantName), maxTokens: opts.maxTokens ?? MAX_OUTPUT_TOKENS });
    } catch (e) {
      failedChunks++;
      console.error("menu translation chunk failed", e);
      return [];
    }
    usage.requests++;
    usage.inputTokens += res.inputTokens;
    usage.outputTokens += res.outputTokens;
    if (res.stopReason === "refusal") {
      refused = true;
      failedChunks++;
      return [];
    }
    if (res.stopReason === "max_tokens" && canSplit && chunk.length > 1) {
      const mid = Math.ceil(chunk.length / 2);
      return [...(await run(chunk.slice(0, mid), false)), ...(await run(chunk.slice(mid), false))];
    }
    const proposals = acceptOutput(chunk, res.output);
    if (!proposals.length) failedChunks++;
    return proposals;
  };

  const results = await mapLimit(chunks, opts.concurrency ?? 3, (c) => run(c, true));
  return { proposals: results.flat(), usage, failedChunks, refused };
}

/* --------------------------------- review ---------------------------------- */

export type ReviewRow = {
  key: string;
  kind: UnitKind;
  lang: MenuLocale;
  label: string;
  source: string;
  current: string;
  proposed: string;
};

export function reviewRows(jobs: Job[], proposals: Proposal[]): ReviewRow[] {
  const byKey = new Map(jobs.map((j) => [j.unit.key, j]));
  const rows: ReviewRow[] = [];
  for (const p of proposals) {
    const j = byKey.get(p.key);
    if (!j) continue;
    const current = j.unit.values[p.lang] ?? "";
    if (current === p.text) continue; // nothing would change
    rows.push({ key: p.key, kind: j.unit.kind, lang: p.lang, label: j.unit.label, source: j.source, current, proposed: p.text });
  }
  return rows;
}

/* ---------------------------------- apply ---------------------------------- */

export type ParsedKey =
  | { entity: "category" | "item" | "special"; id: string; field: "name" | "description" }
  | { entity: "tagline" | "about" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseKey(key: string): ParsedKey | null {
  if (key === "tagline" || key === "about") return { entity: key };
  const m = /^(category|item|special):([^:]+):(name|description)$/.exec(key);
  if (!m || !UUID.test(m[2])) return null;
  return { entity: m[1] as "category" | "item" | "special", id: m[2].toLowerCase(), field: m[3] as "name" | "description" };
}

export const kindOf = (k: ParsedKey): UnitKind => ("field" in k ? (`${k.entity}.${k.field}` as UnitKind) : k.entity);

export type ApplyRow = { key: string; lang: MenuLocale; text: string; edited?: boolean };
type FieldPatch = { name?: string; description?: string; edited: boolean };

export type ApplyPlan = {
  categories: Map<string, Map<MenuLocale, FieldPatch>>;
  items: Map<string, Map<MenuLocale, FieldPatch>>;
  specials: Map<string, Map<MenuLocale, FieldPatch>>;
  tagline: Map<MenuLocale, string>;
  about: Map<MenuLocale, string>;
};

/** Groups accepted rows per entity and language. Invalid keys or texts are dropped (returns how many). */
export function groupApply(rows: ApplyRow[]): { plan: ApplyPlan; rejected: number } {
  const plan: ApplyPlan = { categories: new Map(), items: new Map(), specials: new Map(), tagline: new Map(), about: new Map() };
  let rejected = 0;
  for (const r of rows) {
    const k = parseKey(r.key);
    const text = clean(r.text);
    if (!k || !text || text.length > MAX_LEN[kindOf(k)]) {
      rejected++;
      continue;
    }
    if (!("field" in k)) {
      plan[k.entity].set(r.lang, text);
      continue;
    }
    const map = k.entity === "category" ? plan.categories : k.entity === "item" ? plan.items : plan.specials;
    const perLang = map.get(k.id) ?? new Map<MenuLocale, FieldPatch>();
    const cur = perLang.get(r.lang) ?? { edited: false };
    perLang.set(r.lang, { ...cur, [k.field]: text, edited: cur.edited || !!r.edited });
    map.set(k.id, perLang);
  }
  return { plan, rejected };
}

/**
 * The machine flag of a translation row after a save from the manual editor: a human save clears it,
 * unless the text is unchanged from the machine version (or was just filled by the item "Translate" button).
 */
export function keepMachineFlag(
  prev: { name: string; description: string | null; machineTranslated: boolean } | undefined,
  next: { name: string; description: string | null },
  filledByAi = false,
): boolean {
  if (filledByAi) return true;
  if (!prev?.machineTranslated) return false;
  return prev.name === next.name && (prev.description ?? "") === (next.description ?? "");
}

/* -------------------------------- item draft -------------------------------- */

/** Units for the (unsaved) item form, keyed "draft:name" / "draft:description". */
export function draftUnits(t: Tr, source: string, categoryLabel?: string): Unit[] {
  const name = Object.fromEntries(Object.entries(t).map(([l, v]) => [l, clean(v?.name)]).filter(([, v]) => v)) as Partial<Record<string, string>>;
  const desc = Object.fromEntries(Object.entries(t).map(([l, v]) => [l, clean(v?.description)]).filter(([, v]) => v)) as Partial<Record<string, string>>;
  const label = pick(name, source);
  return [
    { key: "draft:name", kind: "item.name", values: name, label, context: categoryLabel || undefined },
    { key: "draft:description", kind: "item.description", values: desc, label, context: label || undefined },
  ];
}
