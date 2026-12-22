import { createFileRoute, notFound } from "@tanstack/react-router";
import { PlatformAdminConsole } from "@/client/features/admin/PlatformAdminConsole";
import { pageHead } from "@/client/lib/pageHead";
import { isHostedClientAuthMode } from "@/lib/auth-mode";

export const Route = createFileRoute("/_app/admin")({
  head: () => pageHead("Platform Admin"),
  ssr: false,
  beforeLoad: () => {
    if (!isHostedClientAuthMode()) {
      throw notFound();
    }
  },
  component: PlatformAdminConsole,
});
