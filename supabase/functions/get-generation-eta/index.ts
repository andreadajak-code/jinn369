import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const DEFAULTS_S: Record<string, number> = {
  "gpt-image-2.5-flare": 15,
  "gpt-image-2.5-sunburst": 20,
  "gpt-image-2.6-flare": 15,
  "gpt-image-2.6-sunburst": 20,
  "gpt-image-1": 35,
  "gpt-image-2": 12,
  "nano-banana": 8,
  "nano-banana-pro": 25,
};
const REF_PENALTY_S = 5;
const MIN_SAMPLES = 5;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { model: rawModel, referenceCount: rawRefs } = await req.json().catch(() => ({}));

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Resolve model — fall back to default_model from app_config
    let model = typeof rawModel === "string" && rawModel.length > 0 ? rawModel : null;
    if (!model) {
      const { data: cfg } = await adminClient
        .from("app_config")
        .select("value")
        .eq("key", "default_model")
        .maybeSingle();
      model = (cfg?.value as string | null) ?? "gpt-image-2.6-sunburst";
    }

    // Bucket reference count: 0,1,2,3,4+
    const refCount = Math.max(0, Math.min(4, Math.round(Number(rawRefs) || 0)));

    const sinceIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

    // Primary: same model + same reference_count bucket
    const primary = await adminClient
      .from("generations")
      .select("duration_ms")
      .eq("success", true)
      .eq("model", model)
      .eq("reference_count", refCount)
      .gte("created_at", sinceIso)
      .not("duration_ms", "is", null)
      .limit(500);

    let etaSeconds: number | null = null;
    let confident = false;
    let sampleSize = 0;

    if (primary.data && primary.data.length >= MIN_SAMPLES) {
      const total = primary.data.reduce((acc, r) => acc + (r.duration_ms ?? 0), 0);
      etaSeconds = Math.round(total / primary.data.length / 1000);
      confident = true;
      sampleSize = primary.data.length;
    } else {
      // Fallback: same model regardless of reference count
      const fb = await adminClient
        .from("generations")
        .select("duration_ms,reference_count")
        .eq("success", true)
        .eq("model", model)
        .gte("created_at", sinceIso)
        .not("duration_ms", "is", null)
        .limit(500);

      if (fb.data && fb.data.length >= MIN_SAMPLES) {
        const total = fb.data.reduce((acc, r) => acc + (r.duration_ms ?? 0), 0);
        const avg = total / fb.data.length / 1000;
        // Add a small penalty per attached reference image
        etaSeconds = Math.round(avg + refCount * REF_PENALTY_S);
        confident = false;
        sampleSize = fb.data.length;
      } else {
        // Hardcoded default
        const base = DEFAULTS_S[model] ?? 30;
        etaSeconds = base + refCount * REF_PENALTY_S;
        confident = false;
        sampleSize = 0;
      }
    }

    return jsonResponse({ etaSeconds, confident, sampleSize, model, referenceCount: refCount });
  } catch (e) {
    console.error("get-generation-eta error:", e);
    return jsonResponse({ etaSeconds: 30, confident: false, sampleSize: 0 }, 200);
  }
});
