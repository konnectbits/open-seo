import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { BitSeoBrandMark } from "@/client/components/BitSeoBrandMark";
import { BRAND } from "@/shared/brand";
import {
  getDefaultLandingContent,
  type LandingContent,
} from "@/shared/landing-content";
import {
  getDefaultNairaCatalog,
  PLAN_FEATURE_LABELS,
  type CatalogPlan,
} from "@/shared/plan-catalog-schema";

interface PublicLandingPayload {
  content: LandingContent;
  plans: CatalogPlan[];
}

function defaultLandingPayload(): PublicLandingPayload {
  return {
    content: getDefaultLandingContent(),
    plans: getDefaultNairaCatalog().plans.filter((p) => p.active),
  };
}

async function fetchPublicLanding(): Promise<PublicLandingPayload> {
  const response = await fetch("/api/landing");
  if (!response.ok) return defaultLandingPayload();
  const data: PublicLandingPayload = await response.json();
  return data?.content ? data : defaultLandingPayload();
}

function formatNgn(amount: number): string {
  return `₦${amount.toLocaleString("en-NG")}`;
}

export function BitSeoLandingPage() {
  const { data } = useQuery({
    queryKey: ["public", "landing"],
    queryFn: fetchPublicLanding,
    initialData: defaultLandingPayload,
    staleTime: 60_000,
  });

  const { content, plans } = data;

  return (
    <div className="h-dvh overflow-y-auto bg-background text-foreground">
      {content.announcementEnabled && content.announcementText && (
        <div className="bg-emerald-600 px-4 py-2 text-center text-xs font-medium text-white">
          {content.announcementText}
        </div>
      )}

      <header className="sticky top-0 z-20 border-b border-border/70 bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/welcome" className="inline-flex items-center">
            <BitSeoBrandMark />
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <a href="#features" className="hover:text-foreground">
              Features
            </a>
            <a href="#pricing" className="hover:text-foreground">
              Pricing
            </a>
            <a href="#faq" className="hover:text-foreground">
              FAQ
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <Link
              to="/sign-in"
              className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
            >
              {content.secondaryCtaLabel}
            </Link>
            <Link
              to="/sign-up"
              className="rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
            >
              {content.primaryCtaLabel}
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-5xl px-4 pt-16 pb-14 text-center sm:px-6 sm:pt-24">
          <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            {content.eyebrow}
          </span>
          <h1 className="mx-auto mt-5 max-w-3xl text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
            {content.headline}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            {content.subheadline}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/sign-up"
              className="rounded-md bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
            >
              {content.primaryCtaLabel}
            </Link>
            <Link
              to="/sign-in"
              className="rounded-md border border-border bg-card px-6 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
            >
              {content.secondaryCtaLabel}
            </Link>
          </div>

          {content.highlights.length > 0 && (
            <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
              {content.highlights.map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  {item}
                </span>
              ))}
            </div>
          )}
        </section>

        <section
          id="features"
          className="border-t border-border/60 bg-muted/20 py-16"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="text-center">
              <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Everything you need to grow search &amp; social visibility
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                One workspace for Google SEO, Local Maps, Social Intelligence,
                and Technical Audits.
              </p>
            </div>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {content.features.map((feature, idx) => (
                <div
                  key={`${feature.title}-${idx}`}
                  className="rounded-xl border border-border/70 bg-card p-5 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-foreground">
                      {feature.title}
                    </h3>
                    {feature.badge && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {feature.badge}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    {feature.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="pricing" className="border-t border-border/60 py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="text-center">
              <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Simple Naira Pricing
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Pay in ₦ via {BRAND.paymentProcessor}. Start free and upgrade
                anytime.
              </p>
            </div>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {plans.map((plan) => (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-xl border bg-card p-5 ${
                    plan.badge
                      ? "border-emerald-500/60 ring-1 ring-emerald-500/40"
                      : "border-border/70"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-foreground">
                        {plan.name}
                      </h3>
                      {plan.badge && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                          {plan.badge}
                        </span>
                      )}
                    </div>
                    <div className="flex items-baseline gap-1 tabular-nums">
                      <span className="text-2xl font-bold text-foreground">
                        {formatNgn(plan.priceNgn)}
                      </span>
                      <span className="text-xs text-muted-foreground">/mo</span>
                    </div>
                    <div className="space-y-1 border-t border-border/60 pt-3 text-xs text-muted-foreground tabular-nums">
                      <div>
                        <strong className="text-foreground">
                          {plan.monthlyCredits.toLocaleString("en-NG")}
                        </strong>{" "}
                        monthly credits
                      </div>
                      <div>
                        Up to{" "}
                        <strong className="text-foreground">
                          {plan.maxProjects}
                        </strong>{" "}
                        projects
                      </div>
                    </div>
                    {plan.features.length > 0 && (
                      <ul className="space-y-1 border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
                        {plan.features.map((f) => (
                          <li key={f}>• {PLAN_FEATURE_LABELS[f]}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <Link
                    to="/sign-up"
                    className={`mt-5 block rounded-md px-4 py-2 text-center text-xs font-semibold ${
                      plan.badge
                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                        : "border border-border bg-background text-foreground hover:bg-muted"
                    }`}
                  >
                    {plan.priceNgn === 0
                      ? "Get Started Free"
                      : `Choose ${plan.name}`}
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {content.faqs.length > 0 && (
          <section
            id="faq"
            className="border-t border-border/60 bg-muted/20 py-16"
          >
            <div className="mx-auto max-w-3xl px-4 sm:px-6">
              <h2 className="text-center text-2xl font-bold tracking-tight text-foreground">
                Frequently Asked Questions
              </h2>
              <div className="mt-8 space-y-4">
                {content.faqs.map((faq, idx) => (
                  <div
                    key={`${faq.question}-${idx}`}
                    className="rounded-xl border border-border/70 bg-card p-5"
                  >
                    <h3 className="text-sm font-semibold text-foreground">
                      {faq.question}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      {faq.answer}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-border/70 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <div>{content.footerTagline}</div>
          <div className="flex items-center gap-4">
            {content.supportEmail && (
              <a
                href={`mailto:${content.supportEmail}`}
                className="hover:text-foreground"
              >
                {content.supportEmail}
              </a>
            )}
            <span>
              © {new Date().getFullYear()} {BRAND.name}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
