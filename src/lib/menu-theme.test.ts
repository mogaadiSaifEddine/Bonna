import { describe, expect, it } from "vitest";
import { DEFAULT_THEME, resolveTheme, themeContrastIssues, themeProps } from "./menu-theme";
import { THEME_PRESETS } from "./template-presets";
import { themeTemplateData } from "./templates";

describe("menu theme", () => {
  it("fills defaults and ignores junk", () => {
    expect(resolveTheme(null)).toEqual(DEFAULT_THEME);
    expect(resolveTheme({ layout: "nope" })).toEqual(DEFAULT_THEME);
    expect(resolveTheme({ layout: "grid" }).layout).toBe("grid");
  });
  it("flags unreadable colours", () => {
    expect(themeContrastIssues({ ...DEFAULT_THEME, text: "#cccccc" }, "#1d3a8a")).toContain("text_background");
    expect(themeContrastIssues(DEFAULT_THEME, "#fafafa")).toContain("primary_background");
    expect(themeContrastIssues(DEFAULT_THEME, "#1d3a8a")).toEqual([]);
  });
  it("exposes only --m-* variables and data-m-* attributes", () => {
    const { vars, attrs } = themeProps(DEFAULT_THEME, "#1d3a8a", "#facc15");
    expect(Object.keys(vars).every((k) => k.startsWith("--m-"))).toBe(true);
    expect(Object.keys(attrs).every((k) => k.startsWith("data-m-"))).toBe(true);
    expect(vars["--m-on-primary"]).toBe("#ffffff");
  });
  it.each(THEME_PRESETS.map((p) => [p.name.en, p.data] as const))("preset %s is valid and readable", (_n, data) => {
    expect(themeTemplateData.safeParse(data).success).toBe(true);
    expect(themeContrastIssues(data.theme, data.primary)).toEqual([]);
  });
});
