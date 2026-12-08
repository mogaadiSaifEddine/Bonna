import { describe, expect, it, vi } from "vitest";
import {
  acceptOutput, buildUserMessage, chunkJobs, collectUnits, draftUnits, groupApply, keepMachineFlag, MAX_LEN, parseKey, planJobs,
  reviewRows, SYSTEM_PROMPT, translateChunks, type CallModel, type Job, type MenuSnapshot, type ModelOutput,
} from "./menu-translate";

const C1 = "11111111-1111-4111-8111-111111111111";
const I1 = "22222222-2222-4222-8222-222222222222";
const I2 = "33333333-3333-4333-8333-333333333333";
const S1 = "44444444-4444-4444-8444-444444444444";

const snapshot: MenuSnapshot = {
  restaurantName: "Café El Medina",
  categories: [
    {
      id: C1,
      t: { fr: { name: "Entrées", description: null }, en: { name: "Starters", description: null } },
      items: [
        { id: I1, t: { fr: { name: "Lablabi", description: "Soupe de pois chiches, cumin, harissa" }, ar: { name: "لبلابي", description: null } } },
        { id: I2, t: { fr: { name: "Brik à l'œuf", description: "" } } },
      ],
    },
  ],
  tagline: { fr: "Cuisine tunisienne maison" },
  about: null,
  specials: [{ id: S1, name: { fr: "Couscous au poisson" }, description: { fr: "Le vendredi" } }],
};

describe("collectUnits / planJobs", () => {
  const units = collectUnits(snapshot, "fr");

  it("creates one unit per translatable string with labels and context", () => {
    const keys = units.map((u) => u.key);
    expect(keys).toContain("tagline");
    expect(keys).not.toContain("about");
    expect(keys).toContain(`item:${I1}:description`);
    expect(keys).toContain(`special:${S1}:name`);
    const desc = units.find((u) => u.key === `item:${I1}:description`)!;
    expect(desc.context).toBe("Lablabi");
    expect(units.find((u) => u.key === `item:${I1}:name`)!.context).toBe("Entrées");
  });

  it("only fills missing languages by default", () => {
    const jobs = planJobs(units, "fr", ["ar", "en"], "missing");
    const by = Object.fromEntries(jobs.map((j) => [j.unit.key, j.targets]));
    expect(by[`category:${C1}:name`]).toEqual(["ar"]); // en exists
    expect(by[`item:${I1}:name`]).toEqual(["en"]); // ar exists
    expect(by[`item:${I1}:description`]).toEqual(["ar", "en"]); // ar description is empty
    expect(by[`item:${I2}:description`]).toBeUndefined(); // empty source
    expect(by[`category:${C1}:description`]).toBeUndefined();
  });

  it("overwrites everything in overwrite mode and never targets the source", () => {
    const jobs = planJobs(units, "fr", ["fr", "ar", "en"], "overwrite");
    expect(jobs.find((j) => j.unit.key === `category:${C1}:name`)!.targets).toEqual(["ar", "en"]);
    expect(jobs.every((j) => !j.targets.includes("fr"))).toBe(true);
  });
});

const job = (key: string, source: string, targets: Job["targets"] = ["en"], kind: Job["unit"]["kind"] = "item.name"): Job => ({
  unit: { key, kind, values: { fr: source }, label: source },
  source,
  targets,
});

describe("chunkJobs", () => {
  it("splits by size budget and entry count", () => {
    const jobs = Array.from({ length: 10 }, (_, i) => job(`k${i}`, "x".repeat(100), ["en", "ar"]));
    const bySize = chunkJobs(jobs, { maxChars: 450, maxEntries: 100 });
    expect(bySize.map((c) => c.length)).toEqual([2, 2, 2, 2, 2]);
    const byCount = chunkJobs(jobs, { maxChars: 1e9, maxEntries: 4 });
    expect(byCount.map((c) => c.length)).toEqual([4, 4, 2]);
  });

  it("keeps an oversized entry alone", () => {
    const chunks = chunkJobs([job("a", "x".repeat(5000)), job("b", "y")], { maxChars: 100, maxEntries: 10 });
    expect(chunks.map((c) => c.length)).toEqual([1, 1]);
  });
});

describe("buildUserMessage", () => {
  it("uses short ids and carries targets and limits", () => {
    const msg = buildUserMessage([job("item:x:name", "Kafteji", ["ar", "ru"])], "fr", "Dar Yasmine");
    expect(msg).toContain("Dar Yasmine");
    const entries = JSON.parse(msg.split("\n").at(-1)!);
    expect(entries).toEqual([{ id: "1", kind: "item.name", text: "Kafteji", targets: ["ar", "ru"], max: MAX_LEN["item.name"] }]);
  });
});

describe("acceptOutput", () => {
  const chunk = [job("item:a:name", "Brik", ["en", "ar"]), job("item:a:description", "Feuille croustillante", ["en"], "item.description")];

  it("maps ids back to keys and drops invalid entries", () => {
    const out: ModelOutput = {
      translations: [
        { id: "1", lang: "en", text: " Brik " },
        { id: "1", lang: "AR", text: "بريك" },
        { id: "1", lang: "en", text: "duplicate" },
        { id: "2", lang: "ar", text: "not requested" },
        { id: "3", lang: "en", text: "unknown id" },
        { id: "2", lang: "xx", text: "bad lang" },
        { id: "2", lang: "en", text: "   " },
      ],
    };
    expect(acceptOutput(chunk, out)).toEqual([
      { key: "item:a:name", lang: "en", text: "Brik" },
      { key: "item:a:name", lang: "ar", text: "بريك" },
    ]);
  });

  it("rejects malformed output and truncates overly long text", () => {
    expect(acceptOutput(chunk, { foo: 1 })).toEqual([]);
    expect(acceptOutput(chunk, null)).toEqual([]);
    const long = acceptOutput(chunk, { translations: [{ id: "1", lang: "en", text: "word ".repeat(100) }] });
    expect(long[0].text.length).toBeLessThanOrEqual(MAX_LEN["item.name"]);
    expect(long[0].text.endsWith("word")).toBe(true);
  });
});

describe("translateChunks (model mocked)", () => {
  const chunks = [[job("a", "Salade", ["en"]), job("b", "Ojja", ["en"])]];
  const answer = (ids: string[]): ModelOutput => ({ translations: ids.map((id) => ({ id, lang: "en", text: `T${id}` })) });

  it("collects proposals and usage", async () => {
    const call = vi.fn<CallModel>(async () => ({ output: answer(["1", "2"]), inputTokens: 100, outputTokens: 20, stopReason: "end_turn" }));
    const res = await translateChunks(chunks, "fr", "R", call);
    expect(res.proposals.map((p) => p.key)).toEqual(["a", "b"]);
    expect(res.usage).toEqual({ requests: 1, inputTokens: 100, outputTokens: 20 });
    expect(call.mock.calls[0][0].system).toBe(SYSTEM_PROMPT);
  });

  it("splits and retries a chunk cut by max_tokens", async () => {
    const call = vi
      .fn<CallModel>()
      .mockResolvedValueOnce({ output: null, inputTokens: 10, outputTokens: 500, stopReason: "max_tokens" })
      .mockResolvedValue({ output: answer(["1"]), inputTokens: 10, outputTokens: 5, stopReason: "end_turn" });
    const res = await translateChunks(chunks, "fr", "R", call);
    expect(call).toHaveBeenCalledTimes(3);
    expect(res.proposals.map((p) => p.key)).toEqual(["a", "b"]);
    expect(res.usage.requests).toBe(3);
  });

  it("reports refusals and errors without throwing", async () => {
    const refused = await translateChunks(chunks, "fr", "R", async () => ({ output: null, inputTokens: 1, outputTokens: 0, stopReason: "refusal" }));
    expect(refused).toMatchObject({ proposals: [], refused: true, failedChunks: 1 });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const failed = await translateChunks(chunks, "fr", "R", async () => { throw new Error("network"); });
    expect(failed).toMatchObject({ proposals: [], refused: false, failedChunks: 1 });
    spy.mockRestore();
  });
});

describe("reviewRows", () => {
  it("shows source, current and proposed, skipping no-op rows", () => {
    const j = { ...job("item:a:name", "Brik", ["en", "ar"]), unit: { key: "item:a:name", kind: "item.name" as const, values: { fr: "Brik", en: "Brik" }, label: "Brik" } };
    const rows = reviewRows([j], [{ key: "item:a:name", lang: "en", text: "Brik" }, { key: "item:a:name", lang: "ar", text: "بريك" }]);
    expect(rows).toEqual([{ key: "item:a:name", kind: "item.name", lang: "ar", label: "Brik", source: "Brik", current: "", proposed: "بريك" }]);
  });
});

describe("parseKey / groupApply", () => {
  it("parses only well-formed keys", () => {
    expect(parseKey(`item:${I1}:name`)).toEqual({ entity: "item", id: I1, field: "name" });
    expect(parseKey("tagline")).toEqual({ entity: "tagline" });
    expect(parseKey("item:not-a-uuid:name")).toBeNull();
    expect(parseKey(`menu:${I1}:name`)).toBeNull();
    expect(parseKey(`item:${I1}:price`)).toBeNull();
  });

  it("groups rows per entity and language and rejects invalid ones", () => {
    const { plan, rejected } = groupApply([
      { key: `item:${I1}:name`, lang: "en", text: "Lablabi" },
      { key: `item:${I1}:description`, lang: "en", text: "Chickpea soup", edited: true },
      { key: `category:${C1}:name`, lang: "ar", text: "مقبلات" },
      { key: "tagline", lang: "en", text: "Homemade Tunisian food" },
      { key: "about", lang: "en", text: "" },
      { key: `item:${I2}:name`, lang: "en", text: "x".repeat(121) },
      { key: "bogus", lang: "en", text: "x" },
    ]);
    expect(rejected).toBe(3);
    expect(plan.items.get(I1)!.get("en")).toEqual({ name: "Lablabi", description: "Chickpea soup", edited: true });
    expect(plan.categories.get(C1)!.get("ar")).toEqual({ name: "مقبلات", edited: false });
    expect(plan.tagline.get("en")).toBe("Homemade Tunisian food");
    expect(plan.about.size).toBe(0);
  });
});

describe("keepMachineFlag", () => {
  const prev = { name: "Brik", description: "Crispy pastry", machineTranslated: true };
  it("keeps the mark only while the machine text is unchanged", () => {
    expect(keepMachineFlag(prev, { name: "Brik", description: "Crispy pastry" })).toBe(true);
    expect(keepMachineFlag(prev, { name: "Brik", description: "Crispy pastry, egg" })).toBe(false);
    expect(keepMachineFlag({ ...prev, machineTranslated: false }, { name: "Brik", description: "Crispy pastry" })).toBe(false);
    expect(keepMachineFlag(undefined, { name: "Brik", description: null })).toBe(false);
    expect(keepMachineFlag(undefined, { name: "Brik", description: null }, true)).toBe(true);
    expect(keepMachineFlag({ name: "A", description: null, machineTranslated: true }, { name: "A", description: "" })).toBe(true);
  });
});

describe("draftUnits", () => {
  it("translates only the missing fields of the item form", () => {
    const units = draftUnits({ fr: { name: "Kafteji", description: "Légumes frits, œuf" }, en: { name: "Kafteji", description: "" } }, "fr", "Plats");
    const jobs = planJobs(units, "fr", ["fr", "ar", "en"], "missing");
    expect(jobs.map((j) => [j.unit.key, j.targets])).toEqual([
      ["draft:name", ["ar"]],
      ["draft:description", ["ar", "en"]],
    ]);
    expect(units[0].context).toBe("Plats");
    expect(units[1].context).toBe("Kafteji");
  });
});

describe("system prompt", () => {
  it("covers Tunisian dish names and Modern Standard Arabic", () => {
    expect(SYSTEM_PROMPT).toMatch(/Lablabi/);
    expect(SYSTEM_PROMPT).toMatch(/transliterated/);
    expect(SYSTEM_PROMPT).toMatch(/Modern Standard Arabic/);
  });
});
