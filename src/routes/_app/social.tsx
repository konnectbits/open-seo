import { createFileRoute } from "@tanstack/react-router";
import { SocialIntelligencePage } from "@/client/features/social/SocialIntelligencePage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/social")({
  head: () => pageHead("Social, Maps & Web Inspector"),
  ssr: false,
  component: SocialIntelligencePage,
});
