import { AppError } from "@/server/lib/errors";

export interface SpendCapSnapshot {
  orgSuspended: boolean;
  orgSuspendedReason?: string | null;
  orgDailySpentUsd: number;
  orgDailyCapUsd: number;
  platformDailySpentUsd: number;
  platformDailyCapUsd: number;
  platformMonthlySpentUsd: number;
  platformMonthlyCapUsd: number;
}

export const DEFAULT_PLATFORM_DAILY_SPEND_CAP_USD = 50;
export const DEFAULT_PLATFORM_MONTHLY_SPEND_CAP_USD = 500;

/**
 * Hard pre-flight circuit breaker for runaway spend and suspended orgs.
 * Rejects any paid call that would breach an organization's daily cap or the
 * platform-wide daily/monthly raw USD spend ceiling.
 */
export function assertWithinSpendCaps(
  snapshot: SpendCapSnapshot,
  estimatedCallUsd: number,
): void {
  if (snapshot.orgSuspended) {
    throw new AppError(
      "FORBIDDEN",
      snapshot.orgSuspendedReason
        ? `Organization suspended: ${snapshot.orgSuspendedReason}`
        : "Organization is currently suspended. Please contact support.",
    );
  }

  const nextOrgDaily =
    snapshot.orgDailySpentUsd + Math.max(0, estimatedCallUsd);
  if (snapshot.orgDailyCapUsd > 0 && nextOrgDaily > snapshot.orgDailyCapUsd) {
    throw new AppError(
      "RATE_LIMITED",
      "Organization daily spend cap reached. Contact support or upgrade your plan to increase your limit.",
    );
  }

  const nextPlatformDaily =
    snapshot.platformDailySpentUsd + Math.max(0, estimatedCallUsd);
  if (
    snapshot.platformDailyCapUsd > 0 &&
    nextPlatformDaily > snapshot.platformDailyCapUsd
  ) {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Platform daily spend safety cap reached. Paid lookups are temporarily paused.",
    );
  }

  const nextPlatformMonthly =
    snapshot.platformMonthlySpentUsd + Math.max(0, estimatedCallUsd);
  if (
    snapshot.platformMonthlyCapUsd > 0 &&
    nextPlatformMonthly > snapshot.platformMonthlyCapUsd
  ) {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Platform monthly spend safety cap reached. Paid lookups are temporarily paused.",
    );
  }
}
