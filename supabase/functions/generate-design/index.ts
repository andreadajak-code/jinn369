const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const STYLE_TEMPLATES: Record<string, string> = {
  inkpunk: `Create a high-resolution, print-ready illustration of {user_prompt} in a square aspect ratio. Use aggressive ink-driven styling with bold vector outlines (4–6px), high-contrast brush strokes, splatter textures, and controlled chaos composition. Combine sharp ink linework with selective neon accents applied sparingly to key focal areas.

Incorporate dynamic motion, asymmetry, and layered ink depth, but keep all elements clean and readable for print. Avoid over-noise—every stroke must feel intentional.

CRITICAL: The background MUST be PURE WHITE (#FFFFFF), solid fill, no gradients. Maintain strong silhouette readability at thumbnail size, crisp edge separation, and avoid transparency or fading edges.`,
  synthwave: `Create a high-resolution, print-ready illustration of {user_prompt} in a square aspect ratio. Use clean vector forms, bold outlines, and controlled neon gradients applied only within the subject. Incorporate synthwave elements like grid perspective lines, retro sun shapes, and geometric glow accents, but keep composition centered and balanced.

Limit the palette to 3–5 dominant neon colors to avoid print muddiness. Use glow effects as sharp edge lighting, not soft airbrush haze.

CRITICAL: The background MUST be PURE WHITE (#FFFFFF), solid fill, no gradients. Ensure high contrast edges and color separation so neon elements remain vibrant when printed.`,
  retro: `Create a high-resolution, print-ready illustration of {user_prompt} in a square aspect ratio. Use muted, limited color palettes (4–6 colors max), bold outlines, and authentic vintage print textures such as halftone dots, subtle grain, and ink wear applied ONLY to the subject.

Design with a screen-print mindset: slightly imperfect fills, off-register feel, and tactile visual texture—but keep edges clean and intentional.

CRITICAL: The background MUST be PURE WHITE (#FFFFFF), solid fill, no gradients. Maintain clear shape readability and avoid overly faded tones that disappear on fabric.`,
  psychedelic: `Create a high-resolution, print-ready illustration of {user_prompt} in a square aspect ratio. Use flowing organic forms, warped geometry, liquid distortions, and hypnotic repetition patterns. Apply vivid, high-contrast colors with sharp boundaries, not blended gradients.

Composition should feel trippy but controlled, with a clear focal point and strong visual hierarchy. Avoid visual overload by structuring chaos into layers.

CRITICAL: The background MUST be PURE WHITE (#FFFFFF), solid fill, no gradients. Ensure distinct color separation and hard edges so details remain sharp in print.`,
  cartoon: `Create a high-resolution, print-ready illustration of {user_prompt} in a square aspect ratio. Use bold black outlines (4–6px), simplified shapes, expressive exaggeration, and clean flat or minimal cell shading.

Focus on strong character readability, playful proportions, and clear visual storytelling. Add subtle graphic accents (splashes, shapes) only if they enhance composition—not clutter it.

CRITICAL: The background MUST be PURE WHITE (#FFFFFF), solid fill, no gradients. Ensure maximum clarity, high contrast, and clean color fills with no soft shading.`,
  popart: `Create a high-resolution, print-ready illustration of {user_prompt} in a square aspect ratio. Use bold graphic composition, thick outlines, halftone dot patterns, and high-contrast primary colors inspired by classic pop art.

Incorporate comic-style shading, speech-bubble energy, and strong visual framing, with deliberate use of negative space. Keep shapes flat, punchy, and highly legible.

CRITICAL: The background MUST be PURE WHITE (#FFFFFF), solid fill, no gradients. Use hard color separations and avoid subtle tones to maintain strong print impact.`,
};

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

    // Validate optional reference image
    let refInline: { mimeType: string; data: string } | null = null;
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
      // Approx size guard: base64 length * 0.75 ≈ bytes
      if (m[2].length * 0.75 > 4 * 1024 * 1024) {
        return new Response(JSON.stringify({ error: "Reference image too large (max 4MB)" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      refInline = { mimeType: m[1], data: m[2] };
    }

    const GOOGLE_AI_API_KEY = Deno.env.get("GOOGLE_AI_API_KEY");
    if (!GOOGLE_AI_API_KEY) {
      return new Response(JSON.stringify({ error: "GOOGLE_AI_API_KEY is not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const styleKey = typeof style === "string" && STYLE_TEMPLATES[style] ? style : "inkpunk";
    const template = STYLE_TEMPLATES[styleKey];
    const fullPrompt = template.replace("{user_prompt}", prompt.trim());

    // Google Generative Language API — Nano Banana 2 (gemini-3.1-flash-image-preview)
    const model = "gemini-3.1-flash-image-preview";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GOOGLE_AI_API_KEY}`;

    const parts: any[] = [{ text: fullPrompt }];
    if (refInline) {
      parts.push({ inlineData: refInline });
    }

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseModalities: ["IMAGE"],
          imageConfig: { aspectRatio: "1:1", imageSize: "2K" },
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("Google AI error:", response.status, errText);
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit exceeded — try again in a moment." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ error: "AI provider error", detail: errText }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await response.json();
    const respParts = data?.candidates?.[0]?.content?.parts ?? [];
    const imagePart = respParts.find((p: any) => p?.inlineData?.data);
    const b64: string | undefined = imagePart?.inlineData?.data;
    const mime: string = imagePart?.inlineData?.mimeType ?? "image/png";

    if (!b64) {
      console.error("No image in response:", JSON.stringify(data).slice(0, 1000));
      return new Response(JSON.stringify({ error: "No image returned by model" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const imageUrl = `data:${mime};base64,${b64}`;

    return new Response(JSON.stringify({ imageUrl }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("generate-design error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
