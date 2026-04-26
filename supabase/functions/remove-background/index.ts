const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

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

const DEFAULT_BG_REMOVER: BgRemoverId = "birefnet-matting";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const FAL_KEY = Deno.env.get("FAL_KEY");
    if (!FAL_KEY) {
      return new Response(JSON.stringify({ error: "FAL_KEY is not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { imageUrl, bgRemover } = await req.json();
    if (!imageUrl || typeof imageUrl !== "string") {
      return new Response(JSON.stringify({ error: "imageUrl is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const removerId: BgRemoverId =
      (typeof bgRemover === "string" && bgRemover in BG_REMOVERS)
        ? (bgRemover as BgRemoverId)
        : DEFAULT_BG_REMOVER;
    const remover = BG_REMOVERS[removerId];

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
      return new Response(
        JSON.stringify({ error: "Background removal submit failed", detail: errText }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const submitData = await submitRes.json();
    const statusUrl: string | undefined = submitData?.status_url;
    const responseUrl: string | undefined = submitData?.response_url;

    if (!statusUrl || !responseUrl) {
      console.error(`bg-remover[${removerId}] missing urls:`, submitData);
      return new Response(
        JSON.stringify({ error: "Background removal: invalid queue response" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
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
        return new Response(
          JSON.stringify({ error: "Background removal job failed" }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
    }

    const resultRes = await fetch(responseUrl, {
      headers: { "Authorization": `Key ${FAL_KEY}` },
    });
    if (!resultRes.ok) {
      const errText = await resultRes.text();
      console.error(`bg-remover[${removerId}] result fetch failed:`, resultRes.status, errText);
      return new Response(
        JSON.stringify({ error: "Background removal: failed to fetch result", detail: errText }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const result = await resultRes.json();
    const outUrl: string | undefined =
      result?.image?.url ?? result?.images?.[0]?.url ?? result?.output?.url;
    if (!outUrl) {
      console.error(`bg-remover[${removerId}] result missing image url:`, JSON.stringify(result).slice(0, 800));
      return new Response(
        JSON.stringify({ error: "Background removal: no image returned" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Re-fetch and inline as data URL for CORS-free use on the frontend.
    const pngRes = await fetch(outUrl);
    if (!pngRes.ok) {
      return new Response(JSON.stringify({ imageUrl: outUrl, bgRemover: removerId }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const buf = new Uint8Array(await pngRes.arrayBuffer());
    let bin = "";
    for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
    const b64 = btoa(bin);
    const dataUrl = `data:image/png;base64,${b64}`;

    return new Response(JSON.stringify({ imageUrl: dataUrl, bgRemover: removerId }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("remove-background error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
