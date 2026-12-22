/**
 * Central white-label brand configuration for BitSEO.
 * Kept isolated in one module so upstream merges from every-app/open-seo stay clean.
 * Upstream MIT LICENSE and copyright notices remain intact in LICENSE and src/server/lib/hybridapi/LICENSE.
 */
export const BRAND = {
  name: "BitSEO",
  legalEntity: "[YOUR REGISTERED COMPANY NAME]",
  domain: "bitseo.example",
  appUrl: "https://app.bitseo.example",
  supportEmail: "support@bitseo.example",
  privacyEmail: "privacy@bitseo.example",
  billingEmail: "billing@bitseo.example",
  jurisdiction: "Federal Republic of Nigeria",
  paymentProcessor: "Paystack",
  currency: "NGN",
} as const;
