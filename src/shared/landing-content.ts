import { z } from "zod";
import { BRAND } from "./brand";

export const landingFeatureSchema = z.object({
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(260),
  badge: z.string().trim().max(30).optional(),
});

export const landingFaqSchema = z.object({
  question: z.string().trim().min(1).max(160),
  answer: z.string().trim().min(1).max(600),
});

export const landingContentSchema = z.object({
  announcementEnabled: z.boolean().default(true),
  announcementText: z.string().trim().max(180).default(""),
  eyebrow: z.string().trim().min(1).max(80),
  headline: z.string().trim().min(1).max(140),
  subheadline: z.string().trim().min(1).max(320),
  primaryCtaLabel: z.string().trim().min(1).max(40),
  secondaryCtaLabel: z.string().trim().min(1).max(40),
  highlights: z.array(z.string().trim().min(1).max(60)).max(6),
  features: z.array(landingFeatureSchema).min(1).max(12),
  faqs: z.array(landingFaqSchema).max(12),
  footerTagline: z.string().trim().max(180),
  supportEmail: z.union([z.string().trim().email().max(120), z.literal("")]),
});

export type LandingFeature = z.infer<typeof landingFeatureSchema>;
export type LandingFaq = z.infer<typeof landingFaqSchema>;
export type LandingContent = z.infer<typeof landingContentSchema>;

export function getDefaultLandingContent(): LandingContent {
  return {
    announcementEnabled: true,
    announcementText:
      "Pay in Nigerian Naira (₦) via Paystack — cards, bank transfer, and USSD.",
    eyebrow: "SEO & Growth Intelligence for Nigerian Teams",
    headline: "Rank higher on Google, Maps, and Social — billed in Naira.",
    subheadline:
      "BitSEO brings keyword research, domain analysis, backlinks, local Google Maps SEO, and social intelligence (Instagram, TikTok, X, YouTube) into one fast workspace.",
    primaryCtaLabel: "Start Free",
    secondaryCtaLabel: "Sign In",
    highlights: [
      "Pay in Naira (₦) via Paystack",
      "Google SEO + Local Maps + Social",
      "24-Hour Smart Caching",
      "No USD Card Required",
    ],
    features: [
      {
        title: "Keyword & SERP Research",
        description:
          "Uncover high-intent Nigerian and global keywords with search volume, CPC, keyword difficulty, and live Google SERP snapshots.",
        badge: "Core SEO",
      },
      {
        title: "Domain & Backlink Intelligence",
        description:
          "Audit any competitor's organic traffic, top ranking pages, referring domains, anchor text, and backlink history.",
        badge: "Core SEO",
      },
      {
        title: "Local Google Maps SEO",
        description:
          "Search local businesses, inspect Google Place details, and track customer reviews across Lagos, Abuja, Port Harcourt, and beyond.",
        badge: "Starter+",
      },
      {
        title: "Social & Brand Intelligence",
        description:
          "Analyze public Instagram profiles, hashtags, TikTok trends, X timelines, and YouTube videos & transcripts in one place.",
        badge: "Pro+",
      },
      {
        title: "Site Audit & Web Inspector",
        description:
          "Crawl technical SEO issues, render JS-heavy pages, and capture live full-page screenshots without separate scraping tools.",
        badge: "Starter+",
      },
      {
        title: "Built for Agencies & Teams",
        description:
          "Manage multiple client websites, roll over top-up credits indefinitely, and export clean client-ready SEO reports.",
        badge: "Agency",
      },
    ],
    faqs: [
      {
        question: "Can I pay in Nigerian Naira without a dollar card?",
        answer:
          "Yes. All BitSEO plans and credit top-ups are billed in Naira (₦) through Paystack — you can pay with local Naira cards, bank transfer, or USSD.",
      },
      {
        question: "Do unused top-up credits expire?",
        answer:
          "Monthly plan credits reset each billing cycle, while one-off top-up credits never expire and roll over indefinitely.",
      },
      {
        question:
          "Which plans include Instagram, TikTok, X, and YouTube tools?",
        answer:
          "Google SEO, Google Maps, and Web Inspector are available from Starter. Social Intelligence (Instagram, TikTok, Twitter/X, YouTube) is included on Pro and Agency plans.",
      },
    ],
    footerTagline: `${BRAND.name} — Modern SEO & Social Intelligence built for growth teams.`,
    supportEmail: BRAND.supportEmail,
  };
}
