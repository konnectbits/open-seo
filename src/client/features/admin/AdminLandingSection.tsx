import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Btn, Panel } from "@/client/components/optic";
import { Section } from "@/client/features/settings/optic/layout";
import type {
  LandingContent,
  LandingFaq,
  LandingFeature,
} from "@/shared/landing-content";

export function AdminLandingSection({
  content,
  isPending,
  onSave,
}: {
  content: LandingContent;
  isPending: boolean;
  onSave: (next: LandingContent) => void;
}) {
  const [draft, setDraft] = useState<LandingContent>(content);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraft(content);
  }, [content]);

  function patch(next: Partial<LandingContent>) {
    setSavedNotice(false);
    setDraft((prev) => ({ ...prev, ...next }));
  }

  function updateFeature(index: number, next: Partial<LandingFeature>) {
    setSavedNotice(false);
    setDraft((prev) => ({
      ...prev,
      features: prev.features.map((item, i) =>
        i === index ? { ...item, ...next } : item,
      ),
    }));
  }

  function updateFaq(index: number, next: Partial<LandingFaq>) {
    setSavedNotice(false);
    setDraft((prev) => ({
      ...prev,
      faqs: prev.faqs.map((item, i) =>
        i === index ? { ...item, ...next } : item,
      ),
    }));
  }

  function handleSave() {
    onSave({
      ...draft,
      features: draft.features.map((f) => ({
        ...f,
        badge: f.badge?.trim() || undefined,
      })),
    });
    setSavedNotice(true);
  }

  return (
    <Section
      title="Landing Page Content (CMS)"
      description="Update the public BitSEO landing page copy, announcement bar, feature cards, and FAQs anytime. Pricing cards sync automatically from your Naira Plans above."
    >
      <Panel className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
          <label className="flex items-center gap-2 text-xs font-medium text-foreground">
            <input
              type="checkbox"
              checked={draft.announcementEnabled}
              onChange={(e) => patch({ announcementEnabled: e.target.checked })}
            />
            Show top announcement bar
          </label>
          <Link
            to="/welcome"
            target="_blank"
            className="text-xs font-medium text-emerald-700 underline underline-offset-4 dark:text-emerald-300"
          >
            Preview Landing Page (/welcome)
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs sm:col-span-2">
            <span className="text-muted-foreground">Announcement Text</span>
            <input
              value={draft.announcementText}
              onChange={(e) => patch({ announcementText: e.target.value })}
              className="h-8 rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Hero Eyebrow</span>
            <input
              value={draft.eyebrow}
              onChange={(e) => patch({ eyebrow: e.target.value })}
              className="h-8 rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Support Email</span>
            <input
              value={draft.supportEmail}
              onChange={(e) => patch({ supportEmail: e.target.value })}
              className="h-8 rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs sm:col-span-2">
            <span className="text-muted-foreground">Hero Headline</span>
            <input
              value={draft.headline}
              onChange={(e) => patch({ headline: e.target.value })}
              className="h-8 rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs sm:col-span-2">
            <span className="text-muted-foreground">Hero Subheadline</span>
            <textarea
              rows={2}
              value={draft.subheadline}
              onChange={(e) => patch({ subheadline: e.target.value })}
              className="rounded-md border border-border bg-background p-2 text-xs text-foreground"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Primary CTA Label</span>
            <input
              value={draft.primaryCtaLabel}
              onChange={(e) => patch({ primaryCtaLabel: e.target.value })}
              className="h-8 rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Secondary CTA Label</span>
            <input
              value={draft.secondaryCtaLabel}
              onChange={(e) => patch({ secondaryCtaLabel: e.target.value })}
              className="h-8 rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
            />
          </label>
        </div>

        <div className="space-y-2 border-t border-border/60 pt-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground">
              Feature Cards ({draft.features.length})
            </span>
            <Btn
              size="sm"
              variant="secondary"
              onClick={() =>
                patch({
                  features: [
                    ...draft.features,
                    {
                      title: "New Feature",
                      description: "Describe what this helps customers do.",
                      badge: "New",
                    },
                  ],
                })
              }
            >
              + Add Feature
            </Btn>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {draft.features.map((item, index) => (
              <div
                key={`feat-${index}`}
                className="space-y-1.5 rounded-md border border-border/70 p-2.5"
              >
                <div className="flex items-center gap-2">
                  <input
                    value={item.title}
                    onChange={(e) =>
                      updateFeature(index, { title: e.target.value })
                    }
                    className="h-7 flex-1 rounded border border-border bg-background px-2 text-xs font-medium"
                  />
                  <input
                    value={item.badge ?? ""}
                    placeholder="Badge"
                    onChange={(e) =>
                      updateFeature(index, { badge: e.target.value })
                    }
                    className="h-7 w-20 rounded border border-border bg-background px-2 text-xs"
                  />
                  {draft.features.length > 1 && (
                    <button
                      type="button"
                      className="text-[11px] text-destructive hover:underline"
                      onClick={() =>
                        patch({
                          features: draft.features.filter(
                            (_, i) => i !== index,
                          ),
                        })
                      }
                    >
                      Remove
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={item.description}
                  onChange={(e) =>
                    updateFeature(index, { description: e.target.value })
                  }
                  className="w-full rounded border border-border bg-background p-1.5 text-xs"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2 border-t border-border/60 pt-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground">
              FAQ Items ({draft.faqs.length})
            </span>
            <Btn
              size="sm"
              variant="secondary"
              onClick={() =>
                patch({
                  faqs: [
                    ...draft.faqs,
                    { question: "New question?", answer: "Answer here." },
                  ],
                })
              }
            >
              + Add FAQ
            </Btn>
          </div>
          {draft.faqs.map((faq, index) => (
            <div
              key={`faq-${index}`}
              className="space-y-1.5 rounded-md border border-border/70 p-2.5"
            >
              <div className="flex items-center gap-2">
                <input
                  value={faq.question}
                  onChange={(e) =>
                    updateFaq(index, { question: e.target.value })
                  }
                  className="h-7 flex-1 rounded border border-border bg-background px-2 text-xs font-medium"
                />
                <button
                  type="button"
                  className="text-[11px] text-destructive hover:underline"
                  onClick={() =>
                    patch({ faqs: draft.faqs.filter((_, i) => i !== index) })
                  }
                >
                  Remove
                </button>
              </div>
              <textarea
                rows={2}
                value={faq.answer}
                onChange={(e) => updateFaq(index, { answer: e.target.value })}
                className="w-full rounded border border-border bg-background p-1.5 text-xs"
              />
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Btn
            size="sm"
            variant="primary"
            disabled={isPending}
            onClick={handleSave}
          >
            {isPending ? "Saving..." : "Save Landing Page"}
          </Btn>
          {savedNotice && (
            <span className="text-xs text-emerald-700 dark:text-emerald-300">
              Saved — live at / and /welcome.
            </span>
          )}
        </div>
      </Panel>
    </Section>
  );
}
