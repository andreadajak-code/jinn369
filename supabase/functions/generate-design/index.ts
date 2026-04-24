const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const TRANSPARENT_RULE = `CRITICAL BACKGROUND RULE: The image MUST have a fully transparent background (alpha channel). Do NOT render any background, scenery, frame, paper texture, gradient, solid color fill, or checkerboard/checkered transparency-indicator pattern. Only the subject itself should be visible — every pixel outside the subject must be transparent. The subject must have clean, well-defined edges with crisp separation from the transparent background.`;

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

const OPENAI_GENERATE_URL = "https://api.openai.com/v1/images/generations";
const OPENAI_EDIT_URL = "https://api.openai.com/v1/images/edits";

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

function dataUrlToBlob(dataUrl: string): { blob: Blob; filename: string } {
  const m = dataUrl.match(/^data:(.+?);base64,(.+)$/);
  if (!m) throw new Error("Invalid data URL");
  const mime = m[1];
  const b64 = m[2];
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
  return { blob: new Blob([bytes], { type: mime }), filename: `reference.${ext}` };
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

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) {
      return new Response(JSON.stringify({ error: "OPENAI_API_KEY is not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const styleKey = typeof style === "string" && STYLE_TEMPLATES[style] ? style : "inkpunk";
    const template = STYLE_TEMPLATES[styleKey];
    const fullPrompt = template.replace("{user_prompt}", prompt.trim());

    let openaiRes: Response;

    if (refDataUrl) {
      // Edit endpoint requires multipart/form-data
      const form = new FormData();
      form.append("model", "gpt-image-1");
      form.append("prompt", fullPrompt);
      form.append("size", "1024x1024");
      form.append("background", "transparent");
      form.append("n", "1");
      const { blob, filename } = dataUrlToBlob(refDataUrl);
      form.append("image[]", blob, filename);

      openaiRes = await fetch(OPENAI_EDIT_URL, {
        method: "POST",
        headers: { "Authorization": `Bearer ${OPENAI_API_KEY}` },
        body: form,
      });
    } else {
      openaiRes = await fetch(OPENAI_GENERATE_URL, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${OPENAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-image-1",
          prompt: fullPrompt,
          size: "1024x1024",
          background: "transparent",
          n: 1,
        }),
      });
    }

    if (!openaiRes.ok) {
      const errText = await openaiRes.text();
      console.error("OpenAI image error:", openaiRes.status, errText);
      if (openaiRes.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit exceeded — try again in a moment." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const policyMsg = detectContentPolicyError(errText, openaiRes.status);
      if (policyMsg) {
        return new Response(
          JSON.stringify({ error: policyMsg }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({ error: "Image generation failed", detail: errText }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const result = await openaiRes.json();
    const item = result?.data?.[0];
    const b64: string | undefined = item?.b64_json;
    const url: string | undefined = item?.url;

    let imageUrl: string | null = null;
    if (b64) {
      imageUrl = `data:image/png;base64,${b64}`;
    } else if (url) {
      imageUrl = url;
    }

    if (!imageUrl) {
      console.error("OpenAI result missing image:", JSON.stringify(result).slice(0, 800));
      return new Response(
        JSON.stringify({ error: "Image generation: no image returned" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    return new Response(JSON.stringify({ imageUrl }), {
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
