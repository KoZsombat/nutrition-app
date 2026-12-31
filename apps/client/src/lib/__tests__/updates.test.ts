import { describe, expect, it } from "vitest";
import { compareVersions, parseVersion, updateFromRelease } from "../updates";

describe("version comparison", () => {
  it("parses release tags and app versions", () => {
    expect(parseVersion("v1")).toEqual([1]);
    expect(parseVersion("1.0.0")).toEqual([1, 0, 0]);
    expect(parseVersion("V2.3.4-beta")).toEqual([2, 3, 4]);
    expect(parseVersion("release-1")).toBeNull();
    expect(parseVersion("")).toBeNull();
  });

  it("treats missing trailing segments as zero", () => {
    expect(compareVersions("v1", "1.0")).toBe(0);
    expect(compareVersions("1.0.0", "1")).toBe(0);
    expect(compareVersions("1.0.1", "1.0")).toBe(1);
    expect(compareVersions("v2", "1.9.9")).toBe(1);
    expect(compareVersions("1.2", "1.2.1")).toBe(-1);
  });

  it("returns null when a version cannot be read", () => {
    expect(compareVersions("latest", "1.0")).toBeNull();
  });
});

describe("updateFromRelease", () => {
  it("reports a newer GitHub release", () => {
    expect(
      updateFromRelease("1.0", {
        tag_name: "v2",
        html_url: "https://github.com/KoZsombat/nutrition-app/releases/tag/v2",
      }),
    ).toEqual({
      currentVersion: "1.0",
      latestVersion: "2",
      latestTag: "v2",
      releaseUrl: "https://github.com/KoZsombat/nutrition-app/releases/tag/v2",
    });
  });

  it("ignores releases that are not newer", () => {
    expect(updateFromRelease("1.1", { tag_name: "v1.1" })).toBeNull();
    expect(updateFromRelease("2.0", { tag_name: "v1" })).toBeNull();
    expect(updateFromRelease("1.0", { tag_name: "latest" })).toBeNull();
    expect(updateFromRelease("1.0", null)).toBeNull();
  });

  it("ignores drafts/prereleases and falls back to the releases page", () => {
    expect(updateFromRelease("1.0", { tag_name: "v2", draft: true })).toBeNull();
    expect(updateFromRelease("1.0", { tag_name: "v2", prerelease: true })).toBeNull();
    expect(updateFromRelease("1.0", { tag_name: "v2", html_url: "javascript:alert(1)" })?.releaseUrl)
      .toBe("https://github.com/KoZsombat/nutrition-app/releases/latest");
  });
});
