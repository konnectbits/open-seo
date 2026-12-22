import { z } from "zod";
import type { HybridApiEndpoint } from "@/server/lib/hybridapi/pricing";

export const socialQuerySchema = z.object({
  platform: z.enum([
    "instagram",
    "tiktok",
    "twitter",
    "youtube",
    "maps",
    "scrape",
  ]),
  action: z.string().trim().min(1).max(60),
  query: z.string().trim().min(1).max(500),
});

export type SocialQueryInput = z.infer<typeof socialQuerySchema>;

interface EndpointResolution {
  endpoint: HybridApiEndpoint;
  body: Record<string, unknown>;
}

export function resolveSocialEndpoint(
  input: SocialQueryInput,
): EndpointResolution | null {
  const q = input.query.trim();
  const handle = q.replace(/^@/, "");
  const tag = q.replace(/^#/, "");

  switch (input.platform) {
    case "instagram":
      switch (input.action) {
        case "user":
          return { endpoint: "/v1/instagram/user", body: { username: handle } };
        case "search":
          return { endpoint: "/v1/instagram/search", body: { query: q } };
        case "hashtag":
          return { endpoint: "/v1/instagram/hashtag", body: { hashtag: tag } };
        case "user_posts":
          return {
            endpoint: "/v1/instagram/user-posts",
            body: { username: handle },
          };
        case "user_reels":
          return {
            endpoint: "/v1/instagram/user-reels",
            body: { username: handle },
          };
        default:
          return null;
      }
    case "tiktok":
      switch (input.action) {
        case "search":
          return { endpoint: "/v1/tiktok/search", body: { query: q } };
        case "search_user":
          return {
            endpoint: "/v1/tiktok/search-user",
            body: { query: handle },
          };
        case "user_posts":
          return {
            endpoint: "/v1/tiktok/user-posts",
            body: { username: handle },
          };
        case "challenge":
          return {
            endpoint: "/v1/tiktok/challenge-videos",
            body: { challenge: tag },
          };
        default:
          return null;
      }
    case "twitter":
      switch (input.action) {
        case "user_tweets":
          return {
            endpoint: "/v1/twitter/user-tweets",
            body: { username: handle },
          };
        case "search":
          return { endpoint: "/v1/twitter/search", body: { query: q } };
        default:
          return null;
      }
    case "youtube":
      switch (input.action) {
        case "search":
          return { endpoint: "/v1/youtube/search", body: { query: q } };
        case "transcript":
          return { endpoint: "/v1/youtube/transcript", body: { video_id: q } };
        case "related":
          return { endpoint: "/v1/youtube/related", body: { video_id: q } };
        default:
          return null;
      }
    case "maps":
      switch (input.action) {
        case "search":
          return { endpoint: "/v1/maps/search", body: { query: q } };
        case "details":
          return { endpoint: "/v1/maps/details", body: { place_id: q } };
        case "reviews":
          return { endpoint: "/v1/maps/reviews", body: { place_id: q } };
        default:
          return null;
      }
    case "scrape":
      switch (input.action) {
        case "markdown":
          return { endpoint: "/v1/scrape", body: { url: q } };
        case "js":
          return { endpoint: "/v1/scrape/js", body: { url: q } };
        case "screenshot":
          return { endpoint: "/v1/scrape/screenshot", body: { url: q } };
        default:
          return null;
      }
  }
}
