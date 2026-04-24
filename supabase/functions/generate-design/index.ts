const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const TRANSPARENT_RULE = `CRITICAL: The background MUST be FULLY TRANSPARENT (alpha = 0). Do NOT render any background color, sky, gradient, paper, frame, shadow plate, or scene behind the subject. Only the subject itself should have visible pixels — every pixel outside the subject must be transparent. Output as a PNG with a true alpha channel, with clean anti-aliased edges and no white or colored halo around the subject.`;

const STYLE_TEMPLATES: Record<string, string> = {
  inkpunk: `Create a high-resolution, print-ready illustration of {user_prompt} in a square aspect ratio. Use aggressive ink-driven styling with bold vector outlines (4–6px), high-contrast brush strokes, splatter textures, and controlled chaos composition. Combine sharp ink linework with selective neon accents applied sparingly to key focal areas.

Incorporate dynamic motion, asymmetry, and layered ink depth, but keep all elements clean and readable for print. Avoid over-noise—every stroke must feel intentional. Maintain strong silhouette readability at thumbnail size and crisp edge separation.

${TRANSPARENT_RULE}`,
  synthwave: `Create a high-resolution, print-ready illustration of {user_prompt} in a square aspect ratio. Use clean vector forms, bold outlines, and controlled neon gradients applied only within the subject. Incorporate synthwave elements like grid perspective lines, retro sun shapes, and geometric glow accents, but keep composition centered and balanced.

Limit the palette to 3–5 dominant neon colors to avoid print muddiness. Use glow effects as sharp edge lighting on the subject itself, not as a background haze. Ensure high contrast edges and color separation so neon elements remain vibrant when printed.

${TRANSPARENT_RULE}`,
  retro: `Create a high-resolution, print-ready illustration of {user_prompt} in a square aspect ratio. Use muted, limited color palettes (4–6 colors max), bold outlines, and authentic vintage print textures such as halftone dots, subtle grain, and ink wear applied ONLY to the subject.

Design with a screen-print mindset: slightly imperfect fills, off-register feel, and tactile visual texture—but keep edges clean and intentional. Maintain clear shape readability and avoid overly faded tones that would disappear on fabric.

${TRANSPARENT_RULE}`,
  psychedelic: `Create a high-resolution, print-ready illustration of {user_prompt} in a square aspect ratio. Use flowing organic forms, warped geometry, liquid distortions, and hypnotic repetition patterns. Apply vivid, high-contrast colors with sharp boundaries, not blended gradients.

Composition should feel trippy but controlled, with a clear focal point and strong visual hierarchy. Avoid visual overload by structuring chaos into layers. Ensure distinct color separation and hard edges so details remain sharp in print.

${TRANSPARENT_RULE}`,
  cartoon: `Create a high-resolution, print-ready illustration of {user_prompt} in a square aspect ratio. Use bold black outlines (4–6px), simplified shapes, expressive exaggeration, and clean flat or minimal cell shading.

Focus on strong character readability, playful proportions, and clear visual storytelling. Add subtle graphic accents (splashes, shapes) only if they enhance composition—not clutter it. Ensure maximum clarity, high contrast, and clean color fills with no soft shading.

${TRANSPARENT_RULE}`,
  popart: `Create a high-resolution, print-ready illustration of {user_prompt} in a square aspect ratio. Use bold graphic composition, thick outlines, halftone dot patterns, and high-contrast primary colors inspired by classic pop art.

Incorporate comic-style shading, speech-bubble energy, and strong visual framing, with deliberate use of negative space. Keep shapes flat, punchy, and highly legible. Use hard color separations and avoid subtle tones to maintain strong print impact.

${TRANSPARENT_RULE}`,
};

const FAL_SUBMIT_TEXT_TO_IMAGE = "https://queue.fal.run/openai/gpt-image-2";
const FAL_SUBMIT_EDIT = "https://queue.fal.run/openai/gpt-image-2/edit";

function detectContentPolicyError(text: string, status: number): string | null {
  const t = (text || "").toLowerCase();
  const policyHints = [
    "content_policy", "content policy", "safety system", "safety_system",
    "moderation_blocked", "was rejected", "not allowed", "violates", "violation",
    "copyright", "intellectual property", "trademark", "public figure", "celebrity",
    "nsfw", "sexual", "minor", "child", "violence", "hateful", "harassment",
    "self-harm", "weapon", "disallowed", "rejected by the safety", "safety filter",
    "image_generation_user_error",
  ];
  if (policyHints.some((h) => t.includes(h))) {
    if (
      t.includes("copyright") || t.includes("trademark") ||
      t.includes("intellectual property") || t.includes("public figure") ||
      t.includes("celebrity")
    ) {
      return "Your prompt was refused for likely copyright or trademark reasons (e.g. a real brand, logo, or public figure). Try describing the subject in your own words instead.";
    }
    return "Your prompt was refused by the AI's safety system. Try rephrasing it without sensitive, explicit, or restricted content.";
  }
  if (status === 400 && (t.includes("invalid_request") || t.includes("bad request"))) {
    return "Your prompt was rejected. Try rephrasing or simplifying it.";
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { prompt, style, referenceImage } = await req.json();

    if (!prompt || typeof prompt !== "string" || prompt.trim().length === 0) {
      return new Response(JSON.stringify({ error: "Prompt is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Validate optional reference image (data URL). fal accepts data URIs directly.
    let refDataUrl: string | null = null;
    if (referenceImage) {
      if (typeof referenceImage !== "string") {
        return new Response(JSON.stringify({ error: "Invalid referenceImage" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const m = referenceImage.match(/^data:(.+?);base64,(.+)$/);
      if (!m) {
        return new Response(JSON.stringify({ error: "referenceImage must be a data URL" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (m[2].length * 0.75 > 4 * 1024 * 1024) {
        return new Response(JSON.stringify({ error: "Reference image too large (max 4MB)" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      refDataUrl = referenceImage;
    }

    const FAL_KEY = Deno.env.get("FAL_KEY");
    if (!FAL_KEY) {
      return new Response(JSON.stringify({ error: "FAL_KEY is not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const styleKey = typeof style === "string" && STYLE_TEMPLATES[style] ? style : "inkpunk";
    const template = STYLE_TEMPLATES[styleKey];
    const fullPrompt = template.replace("{user_prompt}", prompt.trim());

    // Choose endpoint + payload depending on whether a reference image is provided
    const submitUrl = refDataUrl ? FAL_SUBMIT_EDIT : FAL_SUBMIT_TEXT_TO_IMAGE;
    const payload: Record<string, unknown> = {
      prompt: fullPrompt,
      image_size: "square_hd",
      quality: "high",
      num_images: 1,
      output_format: "png",
    };
    if (refDataUrl) {
      payload.image_urls = [refDataUrl];
      payload.image_size = "square_hd";
    }

    const submitRes = await fetch(submitUrl, {
      method: "POST",
      headers: {
        "Authorization": `Key ${FAL_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!submitRes.ok) {
      const errText = await submitRes.text();
      console.error("fal submit failed:", submitRes.status, errText);
      if (submitRes.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit exceeded — try again in a moment." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const policyMsg = detectContentPolicyError(errText, submitRes.status);
      if (policyMsg) {
        return new Response(
          JSON.stringify({ error: policyMsg }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({ error: "Image generation submit failed", detail: errText }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const submitData = await submitRes.json();
    const statusUrl: string | undefined = submitData?.status_url;
    const responseUrl: string | undefined = submitData?.response_url;

    if (!statusUrl || !responseUrl) {
      console.error("fal missing urls:", submitData);
      return new Response(
        JSON.stringify({ error: "Image generation: invalid queue response" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Poll for completion
    const start = Date.now();
    const TIMEOUT_MS = 120_000;
    while (Date.now() - start < TIMEOUT_MS) {
      await new Promise((r) => setTimeout(r, 1500));
      const statusRes = await fetch(statusUrl, {
        headers: { "Authorization": `Key ${FAL_KEY}` },
      });
      if (!statusRes.ok) continue;
      const statusData = await statusRes.json();
      if (statusData?.status === "COMPLETED") break;
      if (statusData?.status === "FAILED" || statusData?.status === "ERROR") {
        console.error("fal job failed:", statusData);
        const raw = JSON.stringify(statusData);
        const policyMsg = detectContentPolicyError(raw, 400);
        if (policyMsg) {
          return new Response(
            JSON.stringify({ error: policyMsg }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({ error: "Image generation job failed" }),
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
        JSON.stringify({ error: "Image generation: failed to fetch result", detail: errText }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const result = await resultRes.json();
    const outUrl: string | undefined = result?.images?.[0]?.url;
    if (!outUrl) {
      console.error("fal result missing image url:", JSON.stringify(result).slice(0, 800));
      return new Response(
        JSON.stringify({ error: "Image generation: no image returned" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Inline as data URL so the frontend can use it as a texture without CORS issues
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
    console.error("generate-design error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
