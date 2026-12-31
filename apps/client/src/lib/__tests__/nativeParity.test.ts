import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (relative: string) => readFileSync(new URL(relative, import.meta.url), "utf8");
const css = read("../../index.css");
const javaSource = read(
  "../../../android/app/src/main/java/dev/kozsombat/nutrition/widgets/WidgetSnapshot.java",
);
const swiftSource = read("../../../ios/App/NutritionWidgets/Snapshot.swift");
const widgetStoreSource = read(
  "../../../android/app/src/main/java/dev/kozsombat/nutrition/widgets/WidgetStore.java",
);
const iosWidgetsPlugin = read("../../../ios/App/App/NativeWidgetsPlugin.swift");
const androidAuthPlugin = read(
  "../../../android/app/src/main/java/dev/kozsombat/nutrition/NativeAuthPlugin.java",
);
const iosAuthPlugin = read("../../../ios/App/App/NativeAuthPlugin.swift");
const iosAppInfoPlugin = read("../../../ios/App/App/NativeAppInfoPlugin.swift");
const androidAppInfoPlugin = read(
  "../../../android/app/src/main/java/dev/kozsombat/nutrition/NativeAppInfoPlugin.java",
);
const androidManifest = read("../../../android/app/src/main/AndroidManifest.xml");
const iosInfoPlist = read("../../../ios/App/App/Info.plist");
const androidMainActivity = read(
  "../../../android/app/src/main/java/dev/kozsombat/nutrition/MainActivity.java",
);
const iosBridge = read("../../../ios/App/App/NutritionBridgeViewController.swift");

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
    expect(swiftPair("onCanvas")).toEqual([
      cssToken(meadow, "--on-canvas"),
      cssToken(night, "--on-canvas"),
    ]);
    expect(swiftPair("onCanvasMuted")).toEqual([
      cssToken(meadow, "--on-canvas-muted"),
      cssToken(night, "--on-canvas-muted"),
    ]);
    expect(swiftPair("sun")).toEqual([cssToken(meadow, "--sun"), cssToken(night, "--sun")]);
  });

  it("matches the scene and widget tokens used by the native renderer", () => {
    const pairs: [string, string][] = [
      ["colorOnCanvas", "--on-canvas"],
      ["colorOnCanvasMuted", "--on-canvas-muted"],
      ["colorMain", "--main"],
      ["colorOnMain", "--on-main"],
      ["colorGround", "--canvas-ground"],
      ["colorBorder", "--border"],
      ["colorSceneSun", "--scene-sun"],
      ["colorSun", "--sun"],
      ["colorCanvasL1", "--canvas-l1"],
      ["colorLeafLight", "--canvas-leaf-light"],
      ["colorLeafDeep", "--canvas-leaf-deep"],
      ["colorHill2", "--canvas-l2"],
      ["colorHill3", "--canvas-l3"],
      ["colorVein", "--canvas-vein"],
      ["colorSceneStroke", "--scene-stroke"],
      ["colorDeepVein", "--scene-deep-vein"],
      ["colorToneDark", "--tone-dark"],
      ["colorPaper", "--paper"],
      ["colorPipInk", "--pip-ink"],
      ["colorProtein", "--macro-protein"],
      ["colorCarbs", "--macro-carbs"],
      ["colorFat", "--macro-fat"],
      ["colorWater", "--sky"],
    ];
    for (const [method, token] of pairs) {
      expect(javaPair(method), method).toEqual([cssToken(meadow, token), cssToken(night, token)]);
    }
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

  it("exposes the same widget theme bridge on Android and iOS", () => {
    expect(widgetStoreSource).toContain("KEY_THEME");
    expect(swiftSource).toContain("themeKey");
    expect(iosWidgetsPlugin).toContain("setTheme");
    expect(iosWidgetsPlugin).toContain("WidgetSnapshot.themeKey");
  });

  it("keeps native auth, app info and deep-link parity", () => {
    expect(androidAuthPlugin).toContain("openExternal");
    expect(iosAuthPlugin).toContain("openExternal");
    expect(androidManifest).toContain('android:scheme="dev.kozsombat.nutrition"');
    expect(iosInfoPlist).toContain("<string>dev.kozsombat.nutrition</string>");
    expect(androidAppInfoPlugin).toContain("getInfo");
    expect(iosAppInfoPlugin).toContain("getInfo");
    expect(androidMainActivity).toContain("NativeAppInfoPlugin.class");
    expect(iosBridge).toContain("NativeAppInfoPlugin()");
  });
});
