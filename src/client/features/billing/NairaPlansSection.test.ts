import { describe, expect, it } from "vitest";
import { pageHead } from "@/client/lib/pageHead";
import { formatNgn } from "./NairaPlansSection";

describe("PR 6: BitSEO frontend branding & Naira billing UI helpers", () => {
  it("formats Naira amounts cleanly with ₦ prefix and grouping", () => {
    expect(formatNgn(0)).toBe("₦0");
    expect(formatNgn(20_000)).toBe("₦20,000");
    expect(formatNgn(165_000)).toBe("₦165,000");
  });

  it("uses BitSEO white-label brand name in pageHead titles", () => {
    expect(pageHead("Billing")).toEqual({
      meta: [{ title: "Billing - BitSEO" }],
    });
    expect(pageHead("Platform Admin")).toEqual({
      meta: [{ title: "Platform Admin - BitSEO" }],
    });
  });
});
