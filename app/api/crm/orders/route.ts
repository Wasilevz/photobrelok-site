import { crmEnabled, listOrders } from "@/lib/crm/db";
import { bad, crash, ok, requireUser } from "@/lib/crm/api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = requireUser(req);
  if (user instanceof Response) return user;
  if (!crmEnabled()) return bad("CRM не настроена: нет ключей Supabase", 503);
  const url = new URL(req.url);
  const days = url.searchParams.get("doneDays");
  const doneDays = days === "all" ? undefined : Math.min(Math.max(Number(days) || 30, 1), 3650);
  try {
    const orders = await listOrders({ doneDays, q: url.searchParams.get("q") ?? undefined });
    return ok({ orders });
  } catch (error) {
    return crash("list", error);
  }
}
