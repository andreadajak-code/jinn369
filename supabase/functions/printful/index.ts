// Central Printful service. All Printful API calls go through here (server-side only).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const BASE = "https://api.printful.com";

async function pf(path: string, token: string, storeId?: string, attempt = 0): Promise<any> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (storeId) headers["X-PF-Store-Id"] = storeId;
  const r = await fetch(BASE + path, { headers });
  if (r.status === 429 && attempt < 2) {
    const wait = Number(r.headers.get("retry-after") ?? "2") * 1000;
    await new Promise((res) => setTimeout(res, Math.min(wait, 5000)));
    return pf(path, token, storeId, attempt + 1);
  }
  if (r.status >= 500 && attempt < 1) return pf(path, token, storeId, attempt + 1);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = body?.error?.message ?? body?.result ?? body?.detail ?? `Printful error ${r.status}`;
    const e: any = new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
    e.status = r.status;
    throw e;
  }
  return body;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const auth = req.headers.get("Authorization") ?? "";
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: u } = await userClient.auth.getUser();
    if (!u.user) return json({ error: "Not signed in" }, 401);
    const { data: isAdmin } = await userClient.rpc("has_role", { _user_id: u.user.id, _role: "admin" });
    if (!isAdmin) return json({ error: "Admins only" }, 403);

    const token = Deno.env.get("PRINTFUL_API_TOKEN");
    const { action, storeId, params = {} } = await req.json().catch(() => ({}));
    if (!token) return json({ connected: false, reason: "missing_token" });

    switch (action) {
      case "status": {
        try {
          const scopes = await pf("/oauth/scopes", token);
          const stores = await pf("/v2/stores", token).catch(() => pf("/stores", token));
          return json({ connected: true, scopes: scopes.result?.scopes ?? [], stores: stores.data ?? stores.result ?? [] });
        } catch (e: any) {
          const reason = e.status === 401 ? "invalid_token" : e.status === 403 ? "missing_scope" : "api_error";
          return json({ connected: false, reason, message: e.message });
        }
      }
      case "catalog": {
        const q = new URLSearchParams({ limit: String(params.limit ?? 20), offset: String(params.offset ?? 0) });
        if (params.category_ids) q.set("category_ids", params.category_ids);
        return json(await pf(`/v2/catalog-products?${q}`, token, storeId));
      }
      case "categories":
        return json(await pf(`/v2/catalog-categories`, token, storeId));
      case "product":
        return json(await pf(`/v2/catalog-products/${Number(params.id)}`, token, storeId));
      case "variants":
        return json(await pf(`/v2/catalog-products/${Number(params.id)}/catalog-variants`, token, storeId));
      case "prices":
        return json(await pf(`/v2/catalog-products/${Number(params.id)}/prices?currency=${encodeURIComponent(params.currency ?? "EUR")}`, token, storeId));
      default:
        return json({ error: "Unknown action" }, 400);
    }
  } catch (e: any) {
    console.error("printful", e);
    return json({ error: e.message ?? "Failed" }, e.status && e.status < 600 ? 502 : 500);
  }
});
