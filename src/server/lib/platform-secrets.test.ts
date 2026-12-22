import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface SettingRow {
  key: string;
  valueJson: string;
  updatedBy: string | null;
  updatedAt: string;
}

const { workerEnv, store } = vi.hoisted(() => ({
  workerEnv: {} as Record<string, unknown>,
  store: new Map<string, SettingRow>(),
}));

vi.mock("cloudflare:workers", () => ({ env: workerEnv }));
vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: () =>
        Object.assign(Promise.resolve(Array.from(store.values())), {
          where: () => ({
            limit: async () => Array.from(store.values()).slice(0, 1),
          }),
        }),
    }),
    insert: () => ({
      values: (row: SettingRow) => ({
        onConflictDoUpdate: async () => {
          store.set(row.key, row);
        },
      }),
    }),
    delete: () => ({
      where: async () => {
        store.clear();
      },
    }),
  },
}));

import {
  clearPlatformSecretValue,
  getPlatformSecretValue,
  isPlatformSecretSettingKey,
  listPlatformCredentialStatuses,
  setPlatformSecretValue,
} from "./platform-secrets";

describe("platform-secrets encrypted storage and env fallback", () => {
  beforeEach(() => {
    store.clear();
    Object.assign(workerEnv, {
      BETTER_AUTH_SECRET: "a".repeat(48),
      DATAFORSEO_API_KEY: "env-dataforseo-key-1234",
    });
  });

  afterEach(() => {
    store.clear();
    for (const key of Object.keys(workerEnv)) delete workerEnv[key];
  });

  it("encrypts admin secrets at rest, overrides env, and never leaks raw secrets in status", async () => {
    expect(await getPlatformSecretValue("DATAFORSEO_API_KEY")).toBe(
      "env-dataforseo-key-1234",
    );

    const { hint } = await setPlatformSecretValue(
      "DATAFORSEO_API_KEY",
      "admin-super-secret-key-9876",
      "admin@bitseo.example",
    );
    expect(hint).toBe("9876");

    const storedRow = store.get("secret:DATAFORSEO_API_KEY");
    expect(storedRow).toBeDefined();
    expect(isPlatformSecretSettingKey(storedRow?.key ?? "")).toBe(true);
    expect(storedRow?.valueJson).not.toContain("admin-super-secret-key-9876");

    expect(await getPlatformSecretValue("DATAFORSEO_API_KEY")).toBe(
      "admin-super-secret-key-9876",
    );

    const { canStoreSecrets, credentials } =
      await listPlatformCredentialStatuses();
    expect(canStoreSecrets).toBe(true);
    const dfs = credentials.find((c) => c.key === "DATAFORSEO_API_KEY");
    expect(dfs?.source).toBe("admin");
    expect(dfs?.hint).toBe("9876");
    expect(dfs?.updatedBy).toBe("admin@bitseo.example");
    expect(JSON.stringify(credentials)).not.toContain(
      "admin-super-secret-key-9876",
    );

    await clearPlatformSecretValue("DATAFORSEO_API_KEY");
    expect(await getPlatformSecretValue("DATAFORSEO_API_KEY")).toBe(
      "env-dataforseo-key-1234",
    );
  });
});
