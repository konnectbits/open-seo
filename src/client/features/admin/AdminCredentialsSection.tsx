import { useState } from "react";
import { Btn, Panel, SectionMessage } from "@/client/components/optic";
import { Section } from "@/client/features/settings/optic/layout";
import { postAdminAction, type AdminCredentialStatus } from "./adminApi";

const TESTABLE_KEYS = new Set([
  "DATAFORSEO_API_KEY",
  "TREG_API_TOKEN",
  "HYBRIDAPI_API_KEY",
]);

function readProp(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) return undefined;
  return Reflect.get(value, key);
}

interface TestResultState {
  ok: boolean;
  message: string;
  latencyMs: number;
}

function formatBadge(item: AdminCredentialStatus): {
  label: string;
  className: string;
} {
  if (item.source === "admin") {
    const suffix = item.hint
      ? item.isSecret
        ? ` ••••${item.hint}`
        : ` (${item.hint})`
      : "";
    return {
      label: `Admin${suffix}`,
      className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    };
  }
  if (item.source === "env") {
    const suffix = item.hint
      ? item.isSecret
        ? ` ••••${item.hint}`
        : ` (${item.hint})`
      : "";
    return {
      label: `Env${suffix}`,
      className: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
    };
  }
  return {
    label: "Not set",
    className: "bg-muted text-muted-foreground",
  };
}

export function AdminCredentialsSection({
  canStoreSecrets,
  credentials,
  isPending,
  onSave,
  onClear,
}: {
  canStoreSecrets: boolean;
  credentials: AdminCredentialStatus[];
  isPending: boolean;
  onSave: (key: string, value: string) => void;
  onClear: (key: string) => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, TestResultState>
  >({});

  async function runConnectionTest(key: string) {
    setTestingKey(key);
    try {
      const response: unknown = await postAdminAction({
        action: "test_credential",
        key,
      });
      const resultObj = readProp(response, "result");
      const ok = Boolean(readProp(resultObj, "ok"));
      const rawMessage = readProp(resultObj, "message");
      const message =
        typeof rawMessage === "string" ? rawMessage : "Test completed.";
      const rawLatency = readProp(resultObj, "latencyMs");
      const latencyMs = typeof rawLatency === "number" ? rawLatency : 0;
      setTestResults((prev) => ({
        ...prev,
        [key]: { ok, message, latencyMs },
      }));
    } catch (error) {
      setTestResults((prev) => ({
        ...prev,
        [key]: {
          ok: false,
          message: error instanceof Error ? error.message : "Test failed",
          latencyMs: 0,
        },
      }));
    } finally {
      setTestingKey(null);
    }
  }

  return (
    <Section
      title="Provider & Billing API Keys"
      description="Platform-managed credentials encrypted at rest with BETTER_AUTH_SECRET. Keys are write-only and never returned to the browser. Clearing an Admin key falls back to server environment variables."
    >
      {!canStoreSecrets && (
        <div className="mb-3">
          <SectionMessage title="Encryption secret required">
            Set <code>BETTER_AUTH_SECRET</code> (at least 32 characters) in your
            server environment to save API keys from the dashboard.
          </SectionMessage>
        </div>
      )}

      <Panel className="divide-y divide-border/60">
        {credentials.map((item) => {
          const badge = formatBadge(item);
          const draft = drafts[item.key] ?? "";
          return (
            <div
              key={item.key}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-foreground">
                    {item.label}
                  </span>
                  <code className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                    {item.key}
                  </code>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {item.description}
                </p>
                {item.source === "admin" && item.updatedBy && (
                  <p className="mt-0.5 text-[11px] text-muted-foreground/80">
                    Updated by {item.updatedBy}
                  </p>
                )}
                {testResults[item.key] && (
                  <p
                    className={`mt-1 text-xs ${
                      testResults[item.key].ok
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-destructive"
                    }`}
                  >
                    {testResults[item.key].message}
                    {testResults[item.key].latencyMs > 0
                      ? ` (${testResults[item.key].latencyMs}ms)`
                      : ""}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type={item.isSecret ? "password" : "url"}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={!canStoreSecrets || isPending}
                  placeholder={
                    item.source === "none"
                      ? item.placeholder
                      : "Enter new value to replace"
                  }
                  value={draft}
                  onChange={(e) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [item.key]: e.target.value,
                    }))
                  }
                  className="h-8 w-56 rounded-md border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground/70"
                />
                <Btn
                  size="sm"
                  variant="secondary"
                  disabled={!canStoreSecrets || !draft.trim() || isPending}
                  onClick={() => {
                    const trimmed = draft.trim();
                    if (!trimmed) return;
                    onSave(item.key, trimmed);
                    setDrafts((prev) => ({ ...prev, [item.key]: "" }));
                  }}
                >
                  Save
                </Btn>
                {TESTABLE_KEYS.has(item.key) && item.source !== "none" && (
                  <Btn
                    size="sm"
                    variant="quiet"
                    disabled={isPending || testingKey === item.key}
                    onClick={() => void runConnectionTest(item.key)}
                  >
                    {testingKey === item.key ? "Testing..." : "Test"}
                  </Btn>
                )}
                {item.source === "admin" && (
                  <Btn
                    size="sm"
                    variant="danger"
                    disabled={isPending}
                    onClick={() => onClear(item.key)}
                  >
                    Clear
                  </Btn>
                )}
              </div>
            </div>
          );
        })}
      </Panel>
    </Section>
  );
}
