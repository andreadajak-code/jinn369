const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const FAL_SUBMIT_URL = "https://queue.fal.run/fal-ai/birefnet/v2";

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

    const { imageUrl } = await req.json();
    if (!imageUrl || typeof imageUrl !== "string") {
      return new Response(JSON.stringify({ error: "imageUrl is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // fal.ai accepts data URLs directly as image_url
    const submitRes = await fetch(FAL_SUBMIT_URL, {
      method: "POST",
      headers: {
        "Authorization": `Key ${FAL_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        image_url: imageUrl,
        // "General Use (Heavy)" is the most accurate general-purpose BiRefNet model and
        // handles graphic/illustrative content far better than "Matting", which is tuned
        // for hair/fur on photographs and over-removes solid shapes from artwork.
        model: "General Use (Heavy)",
        operating_resolution: "2048x2048",
        output_format: "png",
        output_mask: false,
        refine_foreground: true,
      }),
    });

    if (!submitRes.ok) {
      const errText = await submitRes.text();
      console.error("fal submit failed:", submitRes.status, errText);
      return new Response(
        JSON.stringify({ error: "Background removal submit failed", detail: errText }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const submitData = await submitRes.json();
    const statusUrl: string | undefined = submitData?.status_url;
    const responseUrl: string | undefined = submitData?.response_url;

    if (!statusUrl || !responseUrl) {
      console.error("fal missing urls:", submitData);
      return new Response(
        JSON.stringify({ error: "Background removal: invalid queue response" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Poll for completion (≤ ~30s)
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
        console.error("fal job failed:", statusData);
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
      console.error("fal result fetch failed:", resultRes.status, errText);
      return new Response(
        JSON.stringify({ error: "Background removal: failed to fetch result", detail: errText }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const result = await resultRes.json();
    const outUrl: string | undefined = result?.image?.url;
    if (!outUrl) {
      console.error("fal result missing image url:", JSON.stringify(result).slice(0, 800));
      return new Response(
        JSON.stringify({ error: "Background removal: no image returned" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Re-fetch the PNG bytes and inline as a data URL so the frontend doesn't need to
    // worry about CORS when drawing onto a canvas / sending into the 3D texture pipeline.
    const pngRes = await fetch(outUrl);
    if (!pngRes.ok) {
      return new Response(JSON.stringify({ imageUrl: outUrl }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const buf = new Uint8Array(await pngRes.arrayBuffer());
    let bin = "";
    for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
    const b64 = btoa(bin);
    const dataUrl = `data:image/png;base64,${b64}`;

    return new Response(JSON.stringify({ imageUrl: dataUrl }), {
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
