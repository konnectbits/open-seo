import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Btn, Panel, SectionMessage } from "@/client/components/optic";
import {
  Section,
  WorkspacePage,
} from "@/client/features/settings/optic/layout";

type PlatformId =
  | "instagram"
  | "tiktok"
  | "twitter"
  | "youtube"
  | "maps"
  | "scrape";

interface PlatformConfig {
  id: PlatformId;
  label: string;
  planBadge: "Pro+" | "Starter+";
  actions: Array<{
    id: string;
    label: string;
    placeholder: string;
  }>;
}

const PLATFORMS: readonly PlatformConfig[] = [
  {
    id: "instagram",
    label: "Instagram",
    planBadge: "Pro+",
    actions: [
      { id: "user", label: "Profile Lookup", placeholder: "@username" },
      {
        id: "search",
        label: "Search Accounts/Tags",
        placeholder: "lagos fashion",
      },
      {
        id: "hashtag",
        label: "Hashtag Insights",
        placeholder: "#lagosbusiness",
      },
      { id: "user_posts", label: "User Posts", placeholder: "@username" },
      { id: "user_reels", label: "User Reels", placeholder: "@username" },
    ],
  },
  {
    id: "tiktok",
    label: "TikTok",
    planBadge: "Pro+",
    actions: [
      { id: "search", label: "Search Videos", placeholder: "seo tips nigeria" },
      {
        id: "search_user",
        label: "Search Creators",
        placeholder: "creator handle",
      },
      { id: "user_posts", label: "Creator Videos", placeholder: "@username" },
      {
        id: "challenge",
        label: "Hashtag Challenge",
        placeholder: "#smallbusiness",
      },
    ],
  },
  {
    id: "twitter",
    label: "Twitter / X",
    planBadge: "Pro+",
    actions: [
      { id: "user_tweets", label: "User Timeline", placeholder: "@handle" },
      { id: "search", label: "Search Tweets", placeholder: "fintech lagos" },
    ],
  },
  {
    id: "youtube",
    label: "YouTube",
    planBadge: "Pro+",
    actions: [
      {
        id: "search",
        label: "Search Videos",
        placeholder: "seo tutorial nigeria",
      },
      {
        id: "transcript",
        label: "Video Transcript",
        placeholder: "YouTube video ID",
      },
      {
        id: "related",
        label: "Related Videos",
        placeholder: "YouTube video ID",
      },
    ],
  },
  {
    id: "maps",
    label: "Google Maps",
    planBadge: "Starter+",
    actions: [
      {
        id: "search",
        label: "Search Local Places",
        placeholder: "digital agency Victoria Island Lagos",
      },
      { id: "details", label: "Place Details", placeholder: "Google Place ID" },
      { id: "reviews", label: "Place Reviews", placeholder: "Google Place ID" },
    ],
  },
  {
    id: "scrape",
    label: "Web Inspector",
    planBadge: "Starter+",
    actions: [
      {
        id: "markdown",
        label: "Scrape Markdown",
        placeholder: "https://example.com",
      },
      {
        id: "js",
        label: "Render JS (Headless Chrome)",
        placeholder: "https://example.com",
      },
      {
        id: "screenshot",
        label: "Capture Screenshot",
        placeholder: "https://example.com",
      },
    ],
  },
];

interface SocialSuccessResponse {
  ok: true;
  platform: PlatformId;
  action: string;
  endpoint: string;
  cached: boolean;
  costUsd: number;
  data: Record<string, unknown>;
}

interface SocialErrorResponse {
  ok: false;
  code?: string;
  error?: string;
}

class SocialQueryError extends Error {
  readonly code: string;
  constructor(message: string, code = "ERROR") {
    super(message);
    this.code = code;
  }
}

async function runSocialQuery(payload: {
  platform: PlatformId;
  action: string;
  query: string;
}): Promise<SocialSuccessResponse> {
  const response = await fetch("/api/social/query", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json: SocialSuccessResponse | SocialErrorResponse =
    await response.json();
  if (!json.ok) {
    throw new SocialQueryError(
      json.error ?? `Request failed (${response.status})`,
      json.code ?? "ERROR",
    );
  }
  if (!response.ok) {
    throw new SocialQueryError(`Request failed (${response.status})`, "ERROR");
  }
  return json;
}

export function SocialIntelligencePage() {
  const [platformId, setPlatformId] = useState<PlatformId>("instagram");
  const currentPlatform =
    PLATFORMS.find((p) => p.id === platformId) ?? PLATFORMS[0];
  const [actionId, setActionId] = useState<string>(
    currentPlatform.actions[0].id,
  );
  const [query, setQuery] = useState("");

  const currentAction =
    currentPlatform.actions.find((a) => a.id === actionId) ??
    currentPlatform.actions[0];

  const mutation = useMutation({
    mutationFn: runSocialQuery,
  });

  function selectPlatform(next: PlatformConfig) {
    setPlatformId(next.id);
    setActionId(next.actions[0].id);
    mutation.reset();
  }

  return (
    <WorkspacePage
      title="Social, Maps & Web Inspector"
      description="Powered by HybridAPI with 24-hour response caching. Social channels require Pro or Agency; Maps & Web Inspector are included from Starter."
    >
      <div className="mb-5 flex flex-wrap gap-2">
        {PLATFORMS.map((platform) => {
          const active = platform.id === platformId;
          return (
            <button
              key={platform.id}
              type="button"
              onClick={() => selectPlatform(platform)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                  : "border-border bg-card text-foreground hover:bg-muted/60"
              }`}
            >
              <span>{platform.label}</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] ${
                  active
                    ? "bg-white/20 text-white dark:bg-zinc-950/20 dark:text-zinc-950"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {platform.planBadge}
              </span>
            </button>
          );
        })}
      </div>

      <Section
        title={currentPlatform.label}
        description="Results are cached for 24 hours per query to protect your credit balance."
      >
        <Panel className="p-4">
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!query.trim() || mutation.isPending) return;
              mutation.mutate({
                platform: platformId,
                action: currentAction.id,
                query: query.trim(),
              });
            }}
          >
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-muted-foreground">Endpoint</span>
              <select
                value={currentAction.id}
                onChange={(e) => setActionId(e.target.value)}
                className="h-9 rounded-md border border-border bg-background px-2.5 text-sm text-foreground"
              >
                {currentPlatform.actions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex min-w-[240px] flex-1 flex-col gap-1 text-xs">
              <span className="text-muted-foreground">
                Query / Handle / URL
              </span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={currentAction.placeholder}
                className="h-9 rounded-md border border-border bg-background px-3 text-sm text-foreground"
              />
            </label>

            <Btn
              type="submit"
              variant="primary"
              disabled={!query.trim() || mutation.isPending}
            >
              {mutation.isPending ? "Running..." : "Run Lookup"}
            </Btn>
          </form>
        </Panel>
      </Section>

      {mutation.isError && (
        <div className="mt-4">
          <SectionMessage
            title={
              mutation.error instanceof SocialQueryError &&
              mutation.error.code === "PLAN_UPGRADE_REQUIRED"
                ? "Plan upgrade required"
                : "Lookup could not complete"
            }
          >
            <p>{mutation.error.message}</p>
            {mutation.error instanceof SocialQueryError &&
              mutation.error.code === "PLAN_UPGRADE_REQUIRED" && (
                <div className="mt-2">
                  <Link
                    to="/billing"
                    className="text-xs font-medium underline underline-offset-4"
                  >
                    View Naira Plans in Billing
                  </Link>
                </div>
              )}
          </SectionMessage>
        </div>
      )}

      {mutation.data && (
        <Section
          title="Result"
          description={`Endpoint: ${mutation.data.endpoint}`}
        >
          <Panel className="space-y-3 p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`rounded-full px-2 py-0.5 font-medium ${
                  mutation.data.cached
                    ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                    : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                }`}
              >
                {mutation.data.cached
                  ? "Served from 24h Cache ($0.00)"
                  : `Live HybridAPI ($${mutation.data.costUsd.toFixed(3)})`}
              </span>
              <code className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                POST {mutation.data.endpoint}
              </code>
            </div>

            {typeof mutation.data.data.screenshot === "string" && (
              <img
                src={
                  mutation.data.data.screenshot.startsWith("data:")
                    ? mutation.data.data.screenshot
                    : `data:image/png;base64,${mutation.data.data.screenshot}`
                }
                alt="Captured page screenshot"
                className="max-h-96 rounded-md border border-border object-contain"
              />
            )}

            <pre className="max-h-[480px] overflow-auto rounded-md border border-border/70 bg-muted/30 p-3 text-xs leading-relaxed text-foreground">
              {JSON.stringify(mutation.data.data, null, 2)}
            </pre>
          </Panel>
        </Section>
      )}
    </WorkspacePage>
  );
}
