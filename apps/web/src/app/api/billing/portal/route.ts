import { getBackend } from "@/lib/server/backend";
import { billingConfig, handlePortal } from "@/lib/server/billing";
import { getCurrentContext } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const backend = getBackend();
  return handlePortal(request, {
    getContext: getCurrentContext,
    getSubscription: (ctx) => backend.data.getSubscription(ctx),
    config: billingConfig(process.env, backend.billing !== null),
  });
}
