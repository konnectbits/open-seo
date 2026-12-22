import { DEFAULT_HYBRIDAPI_BASE_URL } from "@/server/lib/hybridapi/client";
import { getPlatformSecretValue } from "@/server/lib/platform-secrets";
import { isSafePublicHttpsUrl } from "@/server/lib/security-guards";

export type TestableCredentialKey =
  | "DATAFORSEO_API_KEY"
  | "TREG_API_TOKEN"
  | "HYBRIDAPI_API_KEY";

export interface CredentialTestResult {
  ok: boolean;
  key: TestableCredentialKey;
  status: number | null;
  latencyMs: number;
  message: string;
}

function readProp(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) return undefined;
  return Reflect.get(value, key);
}

function parseDataforseoBalance(payload: unknown): string | null {
  const tasks = readProp(payload, "tasks");
  if (!Array.isArray(tasks) || tasks.length === 0) return null;
  const results = readProp(tasks[0], "result");
  if (!Array.isArray(results) || results.length === 0) return null;
  const money = readProp(results[0], "money");
  const balance = readProp(money, "balance");
  return typeof balance === "number" ? `$${balance.toFixed(2)}` : null;
}

/**
 * Runs an explicit, admin-triggered connectivity check for a configured
 * provider key without executing paid search endpoints.
 */
export async function testPlatformCredential(
  key: TestableCredentialKey,
): Promise<CredentialTestResult> {
  const secret = (await getPlatformSecretValue(key))?.trim();
  if (!secret) {
    return {
      ok: false,
      key,
      status: null,
      latencyMs: 0,
      message: `${key} is not configured yet.`,
    };
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    if (key === "DATAFORSEO_API_KEY") {
      const response = await fetch(
        "https://api.dataforseo.com/v3/appendix/user_data",
        {
          method: "GET",
          headers: { Authorization: `Basic ${secret}` },
          signal: controller.signal,
        },
      );
      const latencyMs = Date.now() - startedAt;
      if (!response.ok) {
        return {
          ok: false,
          key,
          status: response.status,
          latencyMs,
          message: `DataForSEO rejected credentials (HTTP ${response.status}).`,
        };
      }
      const json: unknown = await response.json().catch(() => null);
      const balance = parseDataforseoBalance(json);
      return {
        ok: true,
        key,
        status: response.status,
        latencyMs,
        message: balance
          ? `Connected to DataForSEO (balance: ${balance}).`
          : "Connected to DataForSEO.",
      };
    }

    if (key === "TREG_API_TOKEN") {
      const response = await fetch(
        "https://treg.to/call/dataforseo/appendix/user_data",
        {
          method: "GET",
          headers: { "X-Treg-Token": secret },
          signal: controller.signal,
        },
      );
      const latencyMs = Date.now() - startedAt;
      return {
        ok: response.ok,
        key,
        status: response.status,
        latencyMs,
        message: response.ok
          ? "Connected via treg.to."
          : `treg.to returned HTTP ${response.status}.`,
      };
    }

    const baseUrl = (
      (await getPlatformSecretValue("HYBRIDAPI_BASE_URL"))?.trim() ||
      DEFAULT_HYBRIDAPI_BASE_URL
    ).replace(/\/+$/, "");

    if (!isSafePublicHttpsUrl(baseUrl)) {
      return {
        ok: false,
        key,
        status: null,
        latencyMs: 0,
        message:
          "HYBRIDAPI_BASE_URL must be a public HTTPS URL (private or loopback hosts are blocked).",
      };
    }

    const response = await fetch(`${baseUrl}/v1/health`, {
      method: "GET",
      headers: {
        "x-api-key": secret,
        Authorization: `Bearer ${secret}`,
      },
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;
    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        key,
        status: response.status,
        latencyMs,
        message: `HybridAPI rejected key at ${baseUrl} (HTTP ${response.status}).`,
      };
    }
    if (response.ok) {
      return {
        ok: true,
        key,
        status: response.status,
        latencyMs,
        message: `HybridAPI reachable at ${baseUrl} (HTTP ${response.status}).`,
      };
    }
    return {
      ok: response.status === 404,
      key,
      status: response.status,
      latencyMs,
      message:
        response.status === 404
          ? `Endpoint host ${baseUrl} responded (HTTP 404 on /v1/health — key saved and ready for SEO calls).`
          : `HybridAPI at ${baseUrl} returned HTTP ${response.status}.`,
    };
  } catch (error) {
    return {
      ok: false,
      key,
      status: null,
      latencyMs: Date.now() - startedAt,
      message:
        error instanceof Error
          ? `Connection error: ${error.message}`
          : "Connection failed.",
    };
  } finally {
    clearTimeout(timeout);
  }
}
