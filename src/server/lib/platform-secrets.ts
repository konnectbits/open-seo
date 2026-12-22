import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  canStoreApiKeys,
  decryptApiKey,
  encryptApiKey,
} from "@/server/lib/apiKeyEncryption";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";

async function loadPlatformDb() {
  const [{ db }, { platformSettings }] = await Promise.all([
    import("@/db"),
    import("@/db/schema"),
  ]);
  return { db, platformSettings };
}

export const PLATFORM_SECRET_PREFIX = "secret:";

export const MANAGED_PLATFORM_SECRET_KEYS = [
  "DATAFORSEO_API_KEY",
  "TREG_API_TOKEN",
  "HYBRIDAPI_API_KEY",
  "HYBRIDAPI_BASE_URL",
  "PAYSTACK_SECRET_KEY",
] as const;

export type ManagedPlatformSecretKey =
  (typeof MANAGED_PLATFORM_SECRET_KEYS)[number];

interface ManagedPlatformSecretMeta {
  key: ManagedPlatformSecretKey;
  label: string;
  description: string;
  placeholder: string;
  isSecret: boolean;
}

const MANAGED_PLATFORM_SECRETS: readonly ManagedPlatformSecretMeta[] = [
  {
    key: "DATAFORSEO_API_KEY",
    label: "DataForSEO API Key",
    description:
      "Base64-encoded DataForSEO login:password for primary SEO data.",
    placeholder: "Base64 login:password",
    isSecret: true,
  },
  {
    key: "TREG_API_TOKEN",
    label: "treg.to API Token",
    description:
      "Optional prepaid DataForSEO proxy token (used if DataForSEO key is unset).",
    placeholder: "treg_...",
    isSecret: true,
  },
  {
    key: "HYBRIDAPI_API_KEY",
    label: "HybridAPI Key",
    description:
      "Alternative SEO provider key (requires Client HybridAPI switch to route client traffic).",
    placeholder: "Bearer API key",
    isSecret: true,
  },
  {
    key: "HYBRIDAPI_BASE_URL",
    label: "HybridAPI Base URL",
    description: "Optional base URL override for HybridAPI.",
    placeholder: "https://api.hybridapi.com",
    isSecret: false,
  },
  {
    key: "PAYSTACK_SECRET_KEY",
    label: "Paystack Secret Key",
    description:
      "Naira billing & webhook verification key (use sk_test_... for local testing).",
    placeholder: "sk_test_... or sk_live_...",
    isSecret: true,
  },
];

const storedSecretSchema = z.object({
  encrypted: z.string().min(1),
  hint: z.string(),
});

export interface PlatformCredentialStatus {
  key: ManagedPlatformSecretKey;
  label: string;
  description: string;
  placeholder: string;
  isSecret: boolean;
  source: "admin" | "env" | "none";
  hint: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

function toStorageKey(key: ManagedPlatformSecretKey): string {
  return `${PLATFORM_SECRET_PREFIX}${key}`;
}

export function isPlatformSecretSettingKey(settingKey: string): boolean {
  return settingKey.startsWith(PLATFORM_SECRET_PREFIX);
}

async function readStoredSecretRow(key: ManagedPlatformSecretKey) {
  try {
    const { db, platformSettings } = await loadPlatformDb();
    const rows = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, toStorageKey(key)))
      .limit(1);
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

function parseStoredSecret(valueJson: string) {
  try {
    const parsed = storedSecretSchema.safeParse(JSON.parse(valueJson));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * Resolves a platform-managed provider credential.
 * Admin-saved encrypted values in `platform_settings` take precedence over
 * environment variables; clearing an admin value falls back to env.
 */
export async function getPlatformSecretValue(
  key: ManagedPlatformSecretKey,
): Promise<string | undefined> {
  const row = await readStoredSecretRow(key);
  if (row) {
    const stored = parseStoredSecret(row.valueJson);
    if (stored) {
      try {
        const decrypted = (await decryptApiKey(stored.encrypted)).trim();
        if (decrypted) return decrypted;
      } catch {
        // Fall back to environment variable if BETTER_AUTH_SECRET changed.
      }
    }
  }
  try {
    return await getOptionalEnvValue(key);
  } catch {
    return undefined;
  }
}

/** Encrypts and stores a platform credential in `platform_settings`. */
export async function setPlatformSecretValue(
  key: ManagedPlatformSecretKey,
  rawValue: string,
  adminEmail: string,
): Promise<{ hint: string }> {
  const value = rawValue.trim();
  const meta = MANAGED_PLATFORM_SECRETS.find((item) => item.key === key);
  const { encryptedApiKey, apiKeyHint } = await encryptApiKey(value);
  const hint = meta?.isSecret === false ? value : apiKeyHint;
  const nowIso = new Date().toISOString();
  const payload = JSON.stringify({ encrypted: encryptedApiKey, hint });

  const { db, platformSettings } = await loadPlatformDb();
  await db
    .insert(platformSettings)
    .values({
      key: toStorageKey(key),
      valueJson: payload,
      updatedBy: adminEmail,
      updatedAt: nowIso,
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        valueJson: payload,
        updatedBy: adminEmail,
        updatedAt: nowIso,
      },
    });

  return { hint };
}

/** Removes an admin-stored platform credential so runtime falls back to env. */
export async function clearPlatformSecretValue(
  key: ManagedPlatformSecretKey,
): Promise<void> {
  const { db, platformSettings } = await loadPlatformDb();
  await db
    .delete(platformSettings)
    .where(eq(platformSettings.key, toStorageKey(key)));
}

/**
 * Returns safe display metadata for all managed platform credentials.
 * Never returns plaintext secrets or encrypted ciphertext.
 */
export async function listPlatformCredentialStatuses(
  settingsRows?: Array<{
    key: string;
    valueJson: string;
    updatedAt: string;
    updatedBy: string | null;
  }>,
): Promise<{
  canStoreSecrets: boolean;
  credentials: PlatformCredentialStatus[];
}> {
  const [canStoreSecrets, rows] = await Promise.all([
    canStoreApiKeys(),
    settingsRows
      ? Promise.resolve(settingsRows)
      : loadPlatformDb().then(({ db, platformSettings }) =>
          db.select().from(platformSettings),
        ),
  ]);

  const byKey = new Map(rows.map((row) => [row.key, row]));

  const credentials = await Promise.all(
    MANAGED_PLATFORM_SECRETS.map(
      async (meta): Promise<PlatformCredentialStatus> => {
        const row = byKey.get(toStorageKey(meta.key));
        if (row) {
          const stored = parseStoredSecret(row.valueJson);
          if (stored) {
            return {
              ...meta,
              source: "admin",
              hint: stored.hint || null,
              updatedAt: row.updatedAt,
              updatedBy: row.updatedBy,
            };
          }
        }

        const envVal = (await getOptionalEnvValue(meta.key))?.trim();
        if (envVal) {
          return {
            ...meta,
            source: "env",
            hint: meta.isSecret ? envVal.slice(-4) : envVal,
            updatedAt: null,
            updatedBy: null,
          };
        }

        return {
          ...meta,
          source: "none",
          hint: null,
          updatedAt: null,
          updatedBy: null,
        };
      },
    ),
  );

  return { canStoreSecrets, credentials };
}
