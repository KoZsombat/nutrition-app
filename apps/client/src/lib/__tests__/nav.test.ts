import { describe, expect, it } from "vitest";
import { visibleNavItems } from "../nav";

describe("visibleNavItems", () => {
  it("shows the Widgets tab only in the native app", () => {
    expect(visibleNavItems(false).map((item) => item.to)).not.toContain("/widgets");
    expect(visibleNavItems(true).map((item) => item.to)).toContain("/widgets");
  });
});
