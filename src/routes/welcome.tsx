import { createFileRoute } from "@tanstack/react-router";
import { BitSeoLandingPage } from "@/client/features/landing/BitSeoLandingPage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/welcome")({
  head: () => pageHead("SEO & Social Intelligence in Naira"),
  ssr: false,
  component: BitSeoLandingPage,
});
