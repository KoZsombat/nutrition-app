import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (relative: string) => readFileSync(new URL(relative, import.meta.url), "utf8");
const css = read("../../index.css");
const javaSource = read(
  "../../../android/app/src/main/java/dev/kozsombat/nutrition/widgets/WidgetSnapshot.java",
);
const swiftSource = read("../../../ios/App/NutritionWidgets/Snapshot.swift");

function cssBlock(selector: string): string {
  const match = css.match(new RegExp(`${selector}\\s*\\{([\\s\\S]*?)\\n\\}`));
  if (!match) throw new Error(`missing CSS block ${selector}`);
  return match[1];
}

function cssToken(block: string, name: string): string {
  const match = block.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!match) throw new Error(`missing CSS token ${name}`);
  return match[1].toLowerCase();
}

// [meadow, night]
function javaPair(method: string): [string, string] {
  const match = javaSource.match(
    new RegExp(
      `${method}\\(\\)\\s*\\{[\\s\\S]*?isMeadow\\(\\)\\s*\\?\\s*"(#[0-9a-fA-F]{6})"\\s*:\\s*"(#[0-9a-fA-F]{6})"`,
    ),
  );
  if (!match) throw new Error(`missing Java color method ${method}`);
  return [match[1].toLowerCase(), match[2].toLowerCase()];
}

function swiftPair(prop: string): [string, string] {
  const match = swiftSource.match(
    new RegExp(
      `var ${prop}: Color \\{ Color\\(hex: isMeadow \\? "(#[0-9a-fA-F]{6})" : "(#[0-9a-fA-F]{6})"\\) \\}`,
    ),
  );
  if (!match) throw new Error(`missing Swift palette ${prop}`);
  return [match[1].toLowerCase(), match[2].toLowerCase()];
}

function javaDefault(name: string): number {
  const match = javaSource.match(new RegExp(`${name} = (\\d+(?:\\.\\d+)?)f?;`));
  if (!match) throw new Error(`missing Java default ${name}`);
  return Number(match[1]);
}

function swiftDefault(prop: string): number {
  const match = swiftSource.match(new RegExp(`var ${prop}: (?:Int|Double) = (\\d+(?:\\.\\d+)?)`));
  if (!match) throw new Error(`missing Swift default ${prop}`);
  return Number(match[1]);
}

describe("native widget contract parity", () => {
  const meadow = cssBlock(":root");
  const night = cssBlock("html.dark");

  it("matches index.css text and muted tokens in Java and Swift", () => {
    expect(javaPair("colorText")).toEqual([cssToken(meadow, "--text"), cssToken(night, "--text")]);
    expect(javaPair("colorMuted")).toEqual([
      cssToken(meadow, "--text-muted"),
      cssToken(night, "--text-muted"),
    ]);
    expect(swiftPair("text")).toEqual([cssToken(meadow, "--text"), cssToken(night, "--text")]);
    expect(swiftPair("muted")).toEqual([
      cssToken(meadow, "--text-muted"),
      cssToken(night, "--text-muted"),
    ]);
  });

  it("uses the same fallback goal defaults in Java and Swift", () => {
    expect(javaDefault("DEFAULT_KCAL_GOAL")).toBe(swiftDefault("kcalGoal"));
    expect(javaDefault("DEFAULT_PROTEIN_GOAL")).toBe(swiftDefault("proteinGoal"));
    expect(javaDefault("DEFAULT_CARBS_GOAL")).toBe(swiftDefault("carbsGoal"));
    expect(javaDefault("DEFAULT_FAT_GOAL")).toBe(swiftDefault("fatGoal"));
    expect(javaDefault("DEFAULT_WATER_GOAL")).toBe(swiftDefault("waterGoal"));
    expect(javaDefault("DEFAULT_WEEK_GOAL")).toBe(swiftDefault("weekGoal"));
  });

  it("decodes the same snapshot fields on both native platforms", () => {
    const fields = [
      "theme",
      "kcal",
      "kcalGoal",
      "protein",
      "proteinGoal",
      "carbs",
      "carbsGoal",
      "fat",
      "fatGoal",
      "water",
      "waterGoal",
      "streak",
      "resting",
      "weekLogged",
      "weekGoal",
      "weekDays",
      "dayKey",
      "restDays",
      "savedDays",
    ];
    for (const field of fields) {
      expect(javaSource).toContain(`"${field}"`);
      expect(swiftSource).toContain(field);
    }
    for (const dayField of ["key", "letter", "status"]) {
      expect(javaSource).toContain(`"${dayField}"`);
      expect(swiftSource).toContain(`let ${dayField}:`);
    }
  });
});
