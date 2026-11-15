async function all(path: string, token: string, storeId?: string): Promise<any[]> {
  const out: any[] = [];
  for (let offset = 0; offset < 2000; offset += 100) {
    const sep = path.includes("?") ? "&" : "?";
    const r = await pf(`${path}${sep}limit=100&offset=${offset}`, token, storeId);
    const d = Array.isArray(r.data) ? r.data : r.data?.variants ?? [];
    out.push(...d);
    if (d.length < 100) return out;
  }
  return out;
}

// Central Printful service. All Printful API calls go through here (server-side only).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const BASE = "https://api.printful.com";

async function pf(path: string, token: string, storeId?: string, attempt = 0, init?: { method: string; body: unknown }): Promise<any> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  if (storeId) headers["X-PF-Store-Id"] = storeId;
  const r = await fetch(BASE + path, { headers, method: init?.method ?? "GET", body: init ? JSON.stringify(init.body) : undefined });
  if (r.status === 429 && attempt < 2) {
    const wait = Number(r.headers.get("retry-after") ?? "2") * 1000;
    await new Promise((res) => setTimeout(res, Math.min(wait, 5000)));
    return pf(path, token, storeId, attempt + 1, init);
  }
  if (r.status >= 500 && attempt < 1 && !init) return pf(path, token, storeId, attempt + 1);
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
      case "sync_model": {
        // Fetch product, all variants and prices from Printful and cache on the model.
        const id = Number(params.id); const modelId = String(params.modelId ?? "");
        if (!id || !modelId) return json({ error: "id and modelId required" }, 400);
        const currency = String(params.currency ?? "EUR");
        const product = (await pf(`/v2/catalog-products/${id}`, token, storeId)).data;
        const variants = await all(`/v2/catalog-products/${id}/catalog-variants`, token, storeId);
        const priceVariants = await all(`/v2/catalog-products/${id}/prices?currency=${currency}`, token, storeId);
        const costById = new Map(priceVariants.map((v: any) => [v.id, Number(v.techniques?.[0]?.discounted_price ?? v.techniques?.[0]?.price ?? 0)]));
        const data = {
          product: { id: product.id, name: product.name, description: product.description, image: product.image, brand: product.brand, model: product.model, techniques: product.techniques, placements: product.placements, sizes: product.sizes, colors: product.colors },
          currency,
          variants: variants.map((v: any) => ({ id: v.id, name: v.name, size: v.size, color: v.color, color_code: v.color_code, image: v.image, cost: costById.get(v.id) ?? null })),
        };
        const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
        const { error } = await admin.from("model_assets").update({ printful_product_id: id, printful_data: data, printful_synced_at: new Date().toISOString() }).eq("id", modelId);
        await admin.from("printful_sync_log").insert({ kind: "sync_model", ref_id: modelId, success: !error, message: error?.message ?? `Synced ${product.name}`, details: { printful_product_id: id, variants: data.variants.length } });
        if (error) throw error;
        return json({ ok: true, data });
      }
      case "draft_order": {
        // Creates a Printful DRAFT order (not confirmed, not charged).
        const { recipient, items, external_id } = params as any;
        if (!recipient?.name || !recipient?.address1 || !recipient?.city || !recipient?.country_code || !Array.isArray(items) || !items.length)
          return json({ error: "Recipient (name, address, city, country) and items are required" }, 400);
        const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
        try {
          const r = await pf(`/orders?confirm=false`, token, storeId, 0, { method: "POST", body: { external_id, recipient, items } });
          const order = r.result;
          if (params.orderId) await admin.from("orders").update({ printful_order_id: order.id, printful_status: order.status }).eq("id", params.orderId);
          await admin.from("printful_sync_log").insert({ kind: "draft_order", ref_id: String(params.orderId ?? ""), success: true, message: `Draft #${order.id}`, details: { costs: order.costs } });
          return json({ ok: true, order: { id: order.id, status: order.status, costs: order.costs } });
        } catch (e: any) {
          await admin.from("printful_sync_log").insert({ kind: "draft_order", ref_id: String(params.orderId ?? ""), success: false, message: e.message });
          throw e;
        }
      }
      case "order_status": {
        const r = await pf(`/orders/${Number(params.printfulOrderId)}`, token, storeId);
        const o = r.result;
        if (params.orderId) {
          const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
          await admin.from("orders").update({ printful_status: o.status }).eq("id", params.orderId);
        }
        return json({ ok: true, order: { id: o.id, status: o.status, costs: o.costs, shipments: o.shipments } });
      }
      default:
        return json({ error: "Unknown action" }, 400);
    }
  } catch (e: any) {
    console.error("printful", e);
    return json({ error: e.message ?? "Failed" }, e.status && e.status < 600 ? 502 : 500);
  }
});
