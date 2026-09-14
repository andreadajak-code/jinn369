import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-fingerprint",
};

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Background-remover registry. Mirrors the one in `generate-design`.
type BgRemoverId =
  | "birefnet-heavy"
  | "birefnet-matting"
  | "birefnet-portrait"
  | "bria-rmbg-2"
  | "pixelcut"
  | "ben-v2";

const BG_REMOVERS: Record<BgRemoverId, { url: string; body: (imageUrl: string) => Record<string, unknown> }> = {
  "birefnet-heavy": {
    url: "https://queue.fal.run/fal-ai/birefnet/v2",
    body: (image_url) => ({
      image_url, model: "General Use (Heavy)", operating_resolution: "2048x2048",
      output_format: "png", output_mask: false, refine_foreground: true,
    }),
  },
  "birefnet-matting": {
    url: "https://queue.fal.run/fal-ai/birefnet/v2",
    body: (image_url) => ({
      image_url, model: "Matting", operating_resolution: "2048x2048",
      output_format: "png", output_mask: false, refine_foreground: true,
    }),
  },
  "birefnet-portrait": {
    url: "https://queue.fal.run/fal-ai/birefnet/v2",
    body: (image_url) => ({
      image_url, model: "Portrait", operating_resolution: "2048x2048",
      output_format: "png", output_mask: false, refine_foreground: true,
    }),
  },
  "bria-rmbg-2": {
    url: "https://queue.fal.run/fal-ai/bria/background/remove",
    body: (image_url) => ({ image_url }),
  },
  "pixelcut": {
    url: "https://queue.fal.run/pixelcut/background-removal",
    body: (image_url) => ({ image_url, output_format: "rgba" }),
  },
  "ben-v2": {
    url: "https://queue.fal.run/fal-ai/ben/v2/image",
    body: (image_url) => ({ image_url }),
  },
};

const DEFAULT_BG_REMOVER: BgRemoverId = "pixelcut";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const FAL_KEY = Deno.env.get("FAL_KEY");
    if (!FAL_KEY) {
      return jsonResponse({ error: "FAL_KEY is not configured" }, 500);
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Detect user vs guest. Guests get a few free background removals tracked
    // by fingerprint+IP, mirroring the generate-design flow.
    const authHeader = req.headers.get("Authorization");
    let userId: string | null = null;
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7);
      const { data } = await adminClient.auth.getUser(token);
      if (data?.user) userId = data.user.id;
    }

    // Load app config (cost + guest limit)
    const { data: cfgRows } = await adminClient
      .from("app_config")
      .select("key,value")
      .in("key", ["model_costs", "guest_free_bg_removals", "signup_bonus_credits"]);
    const config: Record<string, any> = {};
    (cfgRows ?? []).forEach((r: any) => { config[r.key] = r.value; });
    const modelCosts: Record<string, number> = config.model_costs ?? {};
    const cost = Number(modelCosts.bg_removal ?? 5);
    const guestFreeLimit = Number(config.guest_free_bg_removals ?? 3);

    const { imageUrl, bgRemover } = await req.json();
    if (!imageUrl || typeof imageUrl !== "string") {
      return jsonResponse({ error: "imageUrl is required" }, 400);
    }

    const removerId: BgRemoverId =
      (typeof bgRemover === "string" && bgRemover in BG_REMOVERS)
        ? (bgRemover as BgRemoverId)
        : DEFAULT_BG_REMOVER;
    const remover = BG_REMOVERS[removerId];

    // For guests: check + reserve a free slot. We bump the counter immediately
    // and roll it back on failure to mirror the credit-consume/refund pattern.
    let guestHash: string | null = null;
    let guestIncremented = false;
    if (!userId) {
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
      const fp = req.headers.get("x-fingerprint") ?? "no-fp";
      guestHash = await sha256Hex(`${ip}::${fp}`);

      const { data: usage } = await adminClient
        .from("guest_usage")
        .select("bg_removals_used, generations_used")
        .eq("identifier_hash", guestHash)
        .maybeSingle();

      const used = usage?.bg_removals_used ?? 0;
      if (used >= guestFreeLimit) {
        return jsonResponse({
          error: "guest_limit_reached",
          message: `You've used your ${guestFreeLimit} free background removal${guestFreeLimit === 1 ? "" : "s"}. Create a free account to get ${Number(config.signup_bonus_credits ?? 150)} credits free!`,
          requiresAuth: true,
        }, 402);
      }

      // Reserve the slot
      const nextCount = used + 1;
      await adminClient.from("guest_usage").upsert({
        identifier_hash: guestHash,
        bg_removals_used: nextCount,
        generations_used: usage?.generations_used ?? 0,
        last_seen_at: new Date().toISOString(),
      }, { onConflict: "identifier_hash" });
      guestIncremented = true;
    } else {
      // Authed user: consume credits up-front
      const { data: ok, error: rpcErr } = await adminClient.rpc("consume_credits", {
        _user_id: userId,
        _amount: cost,
        _reason: `bg_removal:${removerId}`,
        _metadata: { remover: removerId },
      });
      if (rpcErr) {
        console.error("consume_credits error:", rpcErr);
        return jsonResponse({ error: "Credit check failed" }, 500);
      }
      if (!ok) {
        return jsonResponse({
          error: "insufficient_credits",
          message: `You need ${cost} credits to re-run background removal.`,
          requiresCredits: true,
        }, 402);
      }
    }

    const refund = async (reason: string) => {
      if (userId) {
        await adminClient.rpc("grant_credits", {
          _user_id: userId,
          _amount: cost,
          _reason: `refund:bg_removal:${reason}`,
          _metadata: { remover: removerId },
        });
      } else if (guestHash && guestIncremented) {
        // Roll back the guest counter
        const { data: usage } = await adminClient
          .from("guest_usage")
          .select("bg_removals_used")
          .eq("identifier_hash", guestHash)
          .maybeSingle();
        const cur = usage?.bg_removals_used ?? 0;
        await adminClient.from("guest_usage")
          .update({ bg_removals_used: Math.max(0, cur - 1) })
          .eq("identifier_hash", guestHash);
      }
    };

    const submitRes = await fetch(remover.url, {
      method: "POST",
      headers: {
        "Authorization": `Key ${FAL_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(remover.body(imageUrl)),
    });

    if (!submitRes.ok) {
      const errText = await submitRes.text();
      console.error(`bg-remover[${removerId}] submit failed:`, submitRes.status, errText);
      await refund("submit_failed");
      return jsonResponse({ error: "Background removal submit failed", detail: errText }, 502);
    }

    const submitData = await submitRes.json();
    const statusUrl: string | undefined = submitData?.status_url;
    const responseUrl: string | undefined = submitData?.response_url;

    if (!statusUrl || !responseUrl) {
      console.error(`bg-remover[${removerId}] missing urls:`, submitData);
      await refund("invalid_queue");
      return jsonResponse({ error: "Background removal: invalid queue response" }, 502);
    }

    const start = Date.now();
    const TIMEOUT_MS = 45_000;
    while (Date.now() - start < TIMEOUT_MS) {
      await new Promise((r) => setTimeout(r, 1200));
      const statusRes = await fetch(statusUrl, {
        headers: { "Authorization": `Key ${FAL_KEY}` },
      });
      if (!statusRes.ok) continue;
      const statusData = await statusRes.json();
      if (statusData?.status === "COMPLETED") break;
      if (statusData?.status === "FAILED" || statusData?.status === "ERROR") {
        console.error(`bg-remover[${removerId}] job failed:`, statusData);
        await refund("job_failed");
        return jsonResponse({ error: "Background removal job failed" }, 502);
      }
    }

    const resultRes = await fetch(responseUrl, {
      headers: { "Authorization": `Key ${FAL_KEY}` },
    });
    if (!resultRes.ok) {
      const errText = await resultRes.text();
      console.error(`bg-remover[${removerId}] result fetch failed:`, resultRes.status, errText);
      await refund("result_fetch_failed");
      return jsonResponse({ error: "Background removal: failed to fetch result", detail: errText }, 502);
    }

    const result = await resultRes.json();
    const outUrl: string | undefined =
      result?.image?.url ?? result?.images?.[0]?.url ?? result?.output?.url;
    if (!outUrl) {
      console.error(`bg-remover[${removerId}] result missing image url:`, JSON.stringify(result).slice(0, 800));
      await refund("no_image");
      return jsonResponse({ error: "Background removal: no image returned" }, 502);
    }

    // Re-fetch and inline as data URL for CORS-free use on the frontend.
    const pngRes = await fetch(outUrl);
    let payloadImageUrl = outUrl;
    if (pngRes.ok) {
      const buf = new Uint8Array(await pngRes.arrayBuffer());
      let bin = "";
      for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
      payloadImageUrl = `data:image/png;base64,${btoa(bin)}`;
    }

    // Return new balance for authed users; for guests, return how many free uses are left
    let balance: number | null = null;
    let guestRemaining: number | null = null;
    if (userId) {
      const { data: bal } = await adminClient
        .from("credit_balances")
        .select("balance")
        .eq("user_id", userId)
        .maybeSingle();
      balance = bal?.balance ?? null;
    } else if (guestHash) {
      const { data: usage } = await adminClient
        .from("guest_usage")
        .select("bg_removals_used")
        .eq("identifier_hash", guestHash)
        .maybeSingle();
      guestRemaining = Math.max(0, guestFreeLimit - (usage?.bg_removals_used ?? 0));
    }

    return jsonResponse({
      imageUrl: payloadImageUrl,
      bgRemover: removerId,
      cost: userId ? cost : 0,
      balance,
      guestRemaining,
    });
  } catch (e) {
    console.error("remove-background error:", e);
    return jsonResponse({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});
