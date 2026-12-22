import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AppError } from "@/server/lib/errors";
import { BRAND } from "@/shared/brand";
import {
  assertWithinSpendCaps,
  DEFAULT_PLATFORM_DAILY_SPEND_CAP_USD,
  DEFAULT_PLATFORM_MONTHLY_SPEND_CAP_USD,
} from "./spend-caps";

describe("PR 5: hard spend caps, org suspension & BitSEO brand/license integrity", () => {
  const baseSnapshot = {
    orgSuspended: false,
    orgDailySpentUsd: 2,
    orgDailyCapUsd: 25,
    platformDailySpentUsd: 10,
    platformDailyCapUsd: DEFAULT_PLATFORM_DAILY_SPEND_CAP_USD,
    platformMonthlySpentUsd: 100,
    platformMonthlyCapUsd: DEFAULT_PLATFORM_MONTHLY_SPEND_CAP_USD,
  };

  it("allows calls within org and platform spend caps", () => {
    expect(() => assertWithinSpendCaps(baseSnapshot, 0.05)).not.toThrow();
  });

  it("blocks suspended organizations immediately with FORBIDDEN", () => {
    expect(() =>
      assertWithinSpendCaps(
        {
          ...baseSnapshot,
          orgSuspended: true,
          orgSuspendedReason: "Abuse detected",
        },
        0.01,
      ),
    ).toThrow(AppError);
  });

  it("enforces hard per-org daily cap and platform daily/monthly circuit breakers", () => {
    expect(() =>
      assertWithinSpendCaps({ ...baseSnapshot, orgDailySpentUsd: 24.99 }, 0.05),
    ).toThrow(/Organization daily spend cap/);

    expect(() =>
      assertWithinSpendCaps(
        { ...baseSnapshot, platformDailySpentUsd: 49.99 },
        0.05,
      ),
    ).toThrow(/Platform daily spend safety cap/);

    expect(() =>
      assertWithinSpendCaps(
        { ...baseSnapshot, platformMonthlySpentUsd: 499.99 },
        0.05,
      ),
    ).toThrow(/Platform monthly spend safety cap/);
  });

  it("preserves BitSEO branding config and upstream + ported MIT LICENSE notices", () => {
    expect(BRAND.name).toBe("BitSEO");
    expect(BRAND.paymentProcessor).toBe("Paystack");
    expect(BRAND.currency).toBe("NGN");
    expect(existsSync("LICENSE")).toBe(true);
    expect(existsSync("src/server/lib/hybridapi/LICENSE")).toBe(true);
    expect(readFileSync("src/server/lib/hybridapi/LICENSE", "utf8")).toContain(
      "Copyright (c) 2026 OpenSEO contributors",
    );
  });
});
