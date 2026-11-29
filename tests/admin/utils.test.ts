import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import en from "../../admin/src/translations/en.json";
import { formatDuration, formatJson, getRequester, getStatusColors } from "../../admin/src/utils/format";
import { getTranslation } from "../../admin/src/utils/getTranslation";
import { formatNumber } from "../../admin/src/utils/helpers";
import { prefixPluginTranslations } from "../../admin/src/utils/prefixPluginTranslations";

describe("formatNumber", () => {
  it.each([
    [0, "0"],
    [999, "999"],
    [1000, "1K"],
    [1500, "1.5K"],
    [999_999, "1000K"],
    [1_000_000, "1M"],
    [2_345_678, "2.3M"],
    [1_000_000_000, "1B"],
    [12.34, "12.3"],
  ])("%d -> %s", (value, expected) => {
    expect(formatNumber(value)).toBe(expected);
  });
});

describe("formatDuration", () => {
  it.each([
    [null, "–"],
    [undefined, "–"],
    [NaN, "–"],
    [0, "0 ms"],
    [12.4, "12 ms"],
    [999, "999 ms"],
    [1234, "1.23 s"],
    [12_345, "12.3 s"],
  ])("%s -> %s", (value, expected) => {
    expect(formatDuration(value as any)).toBe(expected);
  });
});

describe("getStatusColors", () => {
  it.each([
    [200, "success100"],
    [204, "success100"],
    [301, "secondary100"],
    [404, "warning100"],
    [500, "danger100"],
    [null, "neutral150"],
  ])("%s -> %s", (status, background) => {
    expect(getStatusColors(status).backgroundColor).toBe(background);
  });
});

describe("formatJson", () => {
  it("pretty prints objects and keeps strings", () => {
    expect(formatJson({ a: 1 })).toBe('{\n  "a": 1\n}');
    expect(formatJson("text")).toBe("text");
    expect(formatJson(null)).toBe("");
    expect(formatJson(undefined)).toBe("");
  });

  it("does not throw on circular values", () => {
    const value: any = {};
    value.self = value;
    expect(formatJson(value)).toBe("[object Object]");
  });
});

describe("getRequester", () => {
  it("prefers the user, then the api token", () => {
    expect(getRequester({ user: { email: "a@b.c" }, apiToken: "CI" })).toEqual({
      type: "user",
      label: "a@b.c",
    });
    expect(getRequester({ user: { username: "bob", email: null } })).toEqual({ type: "user", label: "bob" });
    expect(getRequester({ user: null, apiToken: "CI" })).toEqual({ type: "token", label: "CI" });
    expect(getRequester({})).toEqual({ type: "anonymous", label: "" });
  });
});

describe("translations", () => {
  it("prefixes the keys with the plugin id", () => {
    expect(prefixPluginTranslations({ a: "A", b: "B" }, "logz")).toEqual({ "logz.a": "A", "logz.b": "B" });
    expect(getTranslation("name")).toBe("logz.name");
  });

  it("requires a plugin id", () => {
    expect(() => prefixPluginTranslations({}, "")).toThrow(TypeError);
  });

  it("defines every key used in the admin panel", () => {
    const srcDir = join(__dirname, "../../admin/src");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx?$/.test(entry)) files.push(path);
      }
    };
    walk(srcDir);

    const used = new Set<string>();
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(/translate\(\s*"([^"]+)"/g)) used.add(match[1]);
    }

    // Keys built at runtime
    for (const sort of ["createdAt.desc", "createdAt.asc", "duration.desc", "duration.asc"]) {
      used.add(`logs.sort.${sort}`);
    }

    expect(used.size).toBeGreaterThan(10);
    const missing = [...used].filter((key) => !(key in en));
    expect(missing).toEqual([]);
  });
});
