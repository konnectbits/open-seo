import { AppError } from "@/server/lib/errors";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";

export interface ComplianceFlags {
  /** DataForSEO FAQ requires written permission for hosted MCP endpoints. Default OFF. */
  clientMcpEnabled: boolean;
  /** Raw bulk export gate pending DataForSEO/HybridAPI written terms confirmation. Default OFF. */
  clientRawExportsEnabled: boolean;
  /** HybridAPI terms do not confirm SaaS display rights yet. Default OFF for clients. */
  clientHybridApiEnabled: boolean;
  /** Separate kill-switch for Social APIs (Instagram, TikTok, Twitter/X, YouTube). Default OFF. */
  clientSocialApisEnabled: boolean;
}

export const DEFAULT_COMPLIANCE_FLAGS: ComplianceFlags = {
  clientMcpEnabled: false,
  clientRawExportsEnabled: false,
  clientHybridApiEnabled: false,
  clientSocialApisEnabled: false,
};

export type ComplianceSurface =
  | "mcp"
  | "raw_exports"
  | "hybridapi"
  | "social_apis";

export async function isPlatformAdminEmail(
  email: string | null | undefined,
): Promise<boolean> {
  if (!email) return false;
  const raw = await getOptionalEnvValue("PLATFORM_ADMIN_EMAILS");
  if (!raw) return false;
  const normalized = email.trim().toLowerCase();
  return raw
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
    .includes(normalized);
}

export function isComplianceSurfaceAllowed(
  surface: ComplianceSurface,
  options: {
    flags?: Partial<ComplianceFlags>;
    isPlatformAdmin?: boolean;
  } = {},
): boolean {
  if (options.isPlatformAdmin) return true;
  const flags: ComplianceFlags = {
    ...DEFAULT_COMPLIANCE_FLAGS,
    ...options.flags,
  };
  switch (surface) {
    case "mcp":
      return flags.clientMcpEnabled;
    case "raw_exports":
      return flags.clientRawExportsEnabled;
    case "hybridapi":
      return flags.clientHybridApiEnabled;
    case "social_apis":
      return flags.clientSocialApisEnabled;
  }
}

export function assertClientComplianceAllowed(
  surface: ComplianceSurface,
  options: {
    flags?: Partial<ComplianceFlags>;
    isPlatformAdmin?: boolean;
  } = {},
): void {
  if (!isComplianceSurfaceAllowed(surface, options)) {
    throw new AppError(
      "FORBIDDEN",
      `This feature (${surface}) is currently disabled pending data provider compliance approval.`,
    );
  }
}
