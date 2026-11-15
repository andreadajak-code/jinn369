import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-fingerprint",
};

const TRANSPARENT_RULE = `CRITICAL BACKGROUND RULE: The image MUST have a fully transparent background (alpha channel). Do NOT render any background, scenery, frame, paper texture, gradient, solid color fill, or checkerboard/checkered transparency-indicator pattern. Only the subject itself should be visible — every pixel outside the subject must be transparent. The subject must have clean, well-defined edges with crisp separation from the transparent background.`;

const WHITE_BG_RULE = `CRITICAL BACKGROUND RULE: Render the subject fully isolated on a pure flat white background (#FFFFFF). The background must be solid, even, pure white — no off-white, no cream, no gray, no paper texture, no gradient, no vignette, no scenery, no frame, no border, no shadow on the background, no checkerboard transparency-indicator pattern. The subject itself must have crisp, well-defined edges with strong contrast against the white so it can be cleanly separated by an automated background-removal pass after generation. Do NOT mention or imply transparency.`;

// ---------------------------------------------------------------------------
// Master Prompt Architecture (POD-ready)
//
// Every style template follows the same modular structure derived from the
// "Strategic Architecture for an Automated Design Intelligence System" plan:
//
//   SYSTEM INTENT  → frames the model as a professional POD design agent
//   USER LAYER     → the user's subject is interpolated via {user_prompt}
//   STYLE LAYER    → aesthetic, palette, lighting, market-trend descriptors
//   TECHNICAL LAYER→ POD/DTF/DTG print-readiness constraints
//   {background_rule} → explicit alpha / isolation rule for clean cutouts
//
// Front-loading the most important stylistic + subject keywords in the first
// ~15 words is intentional — GPT Image 2 weights the prompt opening heavily,
// while Nano Banana 2 still benefits from the rich "creative director" body.
// ---------------------------------------------------------------------------

const SYSTEM_INTENT = `You are a professional Graphic Design Agent for a luxury print-on-demand apparel brand. Generate a high-fidelity, production-ready apparel graphic — sharp, screen-print and DTF/DTG friendly, with razor-clean edges and zero AI artifacts.

CRITICAL SAFE-AREA / MARGIN RULE: The subject MUST be fully contained within the central 90% of the canvas, leaving at least a 5% empty margin on every side (top, bottom, left, right). Nothing — no part of the subject, no text, no decorative element, no shadow, no glow, no signature — may touch, cross, or come within 5% of any edge of the image. Treat the outer 5% border as a strict no-draw safe zone so the artwork can be printed without any element being clipped at the edges.`;

const TECH_PRINT_RULES = `TECHNICAL: 4K-class native resolution, 16-bit color depth, sharp focus, no blurred textures, no nonsensical overlapping elements, no watermarks, no signatures, no UI text, no captions, no borders or frames. High-contrast edges with no haloing, no gradient bleed near the subject silhouette, no muddy mid-tones. Composition centered and balanced for chest-print placement on apparel.`;

const STYLE_TEMPLATES: Record<string, string> = {
  // -------------------------------------------------------------------------
  // Existing styles — rewritten with the modular master-prompt structure.
  // -------------------------------------------------------------------------
  inkpunk: `${SYSTEM_INTENT}\n\nSUBJECT: {user_prompt}.\n\nSTYLE LAYER — Inkpunk: aggressive ink-driven illustration with bold vector outlines (4–6 px), high-contrast brush strokes, controlled splatter, and confident asymmetry. Combine sharp ink linework with selective neon accents (electric magenta, cyber cyan, acid yellow) applied sparingly to focal areas only. Lighting is high-key rim-light on the subject, no ambient haze. Mood: rebellious, kinetic, "controlled chaos" — every stroke must feel intentional, never noisy. Reference vibe: zine art, modern tattoo flash, post-punk gig posters.\n\n${TECH_PRINT_RULES}\n\n{background_rule}`,

  synthwave: `${SYSTEM_INTENT}\n\nSUBJECT: {user_prompt}.\n\nSTYLE LAYER — Synthwave / Retro-Futurism: clean vector forms with bold outlines and controlled neon gradients applied only inside the subject. Incorporate trademark synthwave motifs (perspective grid, retro chromed sun, low-poly mountain silhouettes) only as integrated parts of the subject — never as a background. Palette is restricted to 3–5 dominant neons: hot magenta (#FF2EC4), electric cyan (#00E5FF), deep "Future Dusk" purple (#3D1E6D), with optional sunset orange. Lighting is sharp edge-glow / chrome reflection, never soft bloom. Mood: 1980s arcade, Miami sunset, Blade-Runner-meets-Outrun.\n\n${TECH_PRINT_RULES}\n\n{background_rule}`,

  retro: `${SYSTEM_INTENT}\n\nSUBJECT: {user_prompt}.\n\nSTYLE LAYER — Retro / Vintage screen-print: muted, limited palette (4–6 colors maximum) drawn from 1960s–1970s travel posters and 1990s skate-shop tees. Apply authentic vintage print textures — halftone dots, fine paper grain, slight ink wear, and a tasteful off-register feel — ONLY on the subject's fills, never floating in empty space. Bold confident outlines with slightly imperfect screen-printed fills. Lighting is flat with one warm directional light. Mood: nostalgic, tactile, hand-printed — feels like it was pulled off a real silkscreen.\n\n${TECH_PRINT_RULES}\n\n{background_rule}`,

  psychedelic: `${SYSTEM_INTENT}\n\nSUBJECT: {user_prompt}.\n\nSTYLE LAYER — Psychedelic poster art: flowing organic forms, warped geometry, liquid distortions, and hypnotic radial / repetition patterns inspired by 1960s Fillmore posters, Heinz Edelmann, and modern acid-folk illustration. Use vivid, high-contrast colors with hard boundaries — never soft blends. Composition feels trippy but is rigorously structured around a clear focal point and strong visual hierarchy. Lighting is symbolic / non-physical, using color contrast instead of shadows. Mood: hypnotic, ecstatic, dreamlike — chaos rendered with discipline.\n\n${TECH_PRINT_RULES}\n\n{background_rule}`,

  cartoon: `${SYSTEM_INTENT}\n\nSUBJECT: {user_prompt}.\n\nSTYLE LAYER — Modern cartoon character art: bold black outlines (4–6 px), simplified shapes, expressive squash-and-stretch proportions, and clean flat fills with optional minimal cell shading (1 shadow tone, 1 highlight tone — no gradients). Reference vibe: contemporary streetwear mascots, indie animation, modern Saturday-morning cartoons. Strong character readability and playful energy. Optional small graphic accents (stars, bursts, zip lines) only if they reinforce the silhouette.\n\n${TECH_PRINT_RULES}\n\n{background_rule}`,

  popart: `${SYSTEM_INTENT}\n\nSUBJECT: {user_prompt}.\n\nSTYLE LAYER — Pop Art: bold graphic composition with thick outlines, dense halftone dot patterns (Lichtenstein-style), and high-contrast primary colors (true red, cobalt blue, sun yellow, jet black, paper white). Comic-style cell shading, deliberate use of negative space, and optional graphic framing devices like burst shapes. Hard color separations — absolutely no soft tones, no gradients, no painterly blending. Mood: confident, loud, iconic — built for maximum impact at 6 feet away.\n\n${TECH_PRINT_RULES}\n\n{background_rule}`,

  // -------------------------------------------------------------------------
  // New 2025/2026 trend modules from the design intelligence research.
  // -------------------------------------------------------------------------
  quietluxury: `${SYSTEM_INTENT}\n\nSUBJECT: {user_prompt}.\n\nSTYLE LAYER — "Quiet Luxury" minimalist refinement: sophisticated single-color ink-wash or precise vector line-art treatment of the subject, in direct opposition to logo-mania. Generous negative space, golden-ratio composition, and impeccable balance. If type is required, render it in clean bold sans-serif (Tungsten Bold-style) or thin elegant serif (Garamond-style) with generous kerning, perfectly centered. Palette restricted to "Mocha Mousse" warm brown, off-white, soft taupe, and one optional deep accent (charcoal or aged brass). Lighting is implied, not literal. Mood: editorial, expensive, restrained — boutique high-end apparel.\n\n${TECH_PRINT_RULES}\n\n{background_rule}`,

  darkfeminine: `${SYSTEM_INTENT}\n\nSUBJECT: {user_prompt}.\n\nSTYLE LAYER — Dark Feminine Energy / Moody Florals: gothic glamour with high-fashion edge. Intricate detailing, dark florals, rich textures (velvet, dark petals, lace, polished obsidian). Dramatic Rembrandt lighting — deep shadows on one side, luminous highlights on the other — emphasizing material depth. Palette focuses on wine red (#5A0E1F), emerald green (#0F4D3A), charcoal black (#1A1719), and antique gold accents. Mood: mysterious, authoritative, witchy-glamorous — "summertime favorite with a gothic edge". Composition is medium-shot, cinematic, slightly off-center.\n\n${TECH_PRINT_RULES}\n\n{background_rule}`,

  modernnatural: `${SYSTEM_INTENT}\n\nSUBJECT: {user_prompt}.\n\nSTYLE LAYER — Modern Natural / Eco-Botanical: vintage scientific illustration updated with a clean, contemporary line-art approach. Delicate hand-drawn textures, subtle painterly washes, and an organic-symmetry composition that evokes "healing and self-love". Palette is earthy and grounded — olive green (#6B7A3A), terracotta (#C8633F), warm ochre (#D9A24E), bone white, with optional muted sage. Optional supporting motifs: botanical sketches, mountain outlines, leaf studies — integrated with the subject, never floating as background. Mood: tactile, human-made, sustainability-aware — feels like a boutique eco-collection illustration.\n\n${TECH_PRINT_RULES}\n\n{background_rule}`,

  retrofuturist: `${SYSTEM_INTENT}\n\nSUBJECT: {user_prompt}.\n\nSTYLE LAYER — Retro-Futurist Streetwear (Y2K Revival, matured): vibrant 1980s/Y2K aesthetic blended with modern high-performance tech visuals. High-contrast palette of neon cyan (#00E5FF), electric magenta (#FF2EC4), and deep "Future Dusk" purple (#3D1E6D). Bold stylized outlines with a subtle distressed / grainy screen-print texture for vintage authenticity. Integrate geometric motifs (vaporwave grids, chrome reflections, pixel-art accents) into the subject's surfaces. Frame the subject in a dynamic low-angle "main character" perspective. Mood: experimental, eclectic, Gen-Z streetwear with confident swagger.\n\n${TECH_PRINT_RULES}\n\n{background_rule}`,

  twilightrave: `${SYSTEM_INTENT}\n\nSUBJECT: {user_prompt}.\n\nSTYLE LAYER — Twilight Forest Rave: psychedelic nature motifs fused with electric party energy. Surround / merge the subject with high-saturation neon mushrooms, glowing wildlife, mystical fern silhouettes, and bioluminescent sparks. Palette is loud and youthful — electric lime (#B6FF3D), vivid violet (#7A1FFF), neon coral (#FF5C8A), with deep midnight as the contrast anchor. Use vibrant abstract patterns and, where text fits naturally, bubbly cartoon letterforms. Composition is high-energy and visually arresting, designed to pop on AOP streetwear and tween/teen apparel. Mood: festival, glow-in-the-dark, joyfully chaotic.\n\n${TECH_PRINT_RULES}\n\n{background_rule}`,

  aidreamscape: `${SYSTEM_INTENT}\n\nSUBJECT: {user_prompt}.\n\nSTYLE LAYER — AI Dreamscape / Surrealism: render the subject as if it were a luminous 3D glass / liquid-metal artifact existing in an otherworldly scene. Fluid forms, iridescent textures, and surreal spatial logic that "blurs the line between reality and imagination". Use vibrant ombre gradients (sunset-to-aurora), glowing bioluminescent flora as supporting motifs, and physically accurate light refraction / subsurface scattering on the subject's surfaces. Palette: iridescent teal, plasma pink, holographic violet, deep cosmic indigo, with crystalline white highlights. Mood: dreamlike, peaceful, visually intense — premium AOP-ready hero design.\n\n${TECH_PRINT_RULES}\n\n{background_rule}`,

  // Custom style — the {style_layer} placeholder is filled at request time
  // with a Gemini-Flash-improved version of the user-supplied style prompt.
  custom: `${SYSTEM_INTENT}\n\nSUBJECT: {user_prompt}.\n\nSTYLE LAYER — Custom direction (treat as authoritative aesthetic brief): {style_layer}\n\n${TECH_PRINT_RULES}\n\n{background_rule}`,
};

// Improve a short custom-style prompt into a richer "creative director" style brief
// using Gemini Flash Lite (fastest Gemini, native API — NOT the Lovable AI Gateway).
// Falls back to the raw input if Gemini is unavailable.
const STYLE_BRIEF_SYSTEM = `You are an art director writing a one-paragraph STYLE LAYER brief for an apparel print-on-demand graphic. Expand the user's short style description into a richer, concrete aesthetic brief covering: technique/medium, line/edge quality, palette (3-6 colors with hints), lighting/shading approach, mood, and any reference vibes. 60-110 words, single paragraph, no headings, no lists. Do NOT describe the subject, background, transparency, file format, resolution, or composition placement — those are set elsewhere. Output ONLY the brief, no preface.`;

async function improveStyleBriefWithGemini(rawStylePrompt: string, apiKey: string): Promise<string> {
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${apiKey}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: STYLE_BRIEF_SYSTEM }] },
        contents: [{ role: "user", parts: [{ text: rawStylePrompt.trim() }] }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 350 },
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      console.error("style-brief gemini error:", res.status, (await res.text()).slice(0, 200));
      return rawStylePrompt.trim();
    }
    const data = await res.json();
    const text: string | undefined = data?.candidates?.[0]?.content?.parts
      ?.map((p: any) => p?.text).filter(Boolean).join(" ").trim();
    return text && text.length > 0 ? text : rawStylePrompt.trim();
  } catch (e) {
    console.error("style-brief gemini threw:", (e as Error)?.message);
    return rawStylePrompt.trim();
  }
}

const OPENAI_GENERATE_URL = "https://api.openai.com/v1/images/generations";
const OPENAI_EDIT_URL = "https://api.openai.com/v1/images/edits";
// Background-remover registry. All endpoints follow the same fal.ai queue pattern
// (POST → status_url/response_url → fetch resulting image URL). Each entry just
// supplies the submit URL and the request body builder.
type BgRemoverId =
  | "birefnet-heavy"
  | "birefnet-matting"
  | "birefnet-portrait"
  | "bria-rmbg-2"
  | "pixelcut"
  | "ben-v2";

const BG_REMOVERS: Record<BgRemoverId, { url: string; body: (dataUrl: string) => Record<string, unknown> }> = {
  "birefnet-heavy": {
    url: "https://queue.fal.run/fal-ai/birefnet/v2",
    body: (dataUrl) => ({
      image_url: dataUrl,
      model: "General Use (Heavy)",
      operating_resolution: "2048x2048",
      output_format: "png",
      output_mask: false,
      refine_foreground: true,
    }),
  },
  "birefnet-matting": {
    url: "https://queue.fal.run/fal-ai/birefnet/v2",
    body: (dataUrl) => ({
      image_url: dataUrl,
      model: "Matting",
      operating_resolution: "2048x2048",
      output_format: "png",
      output_mask: false,
      refine_foreground: true,
    }),
  },
  "birefnet-portrait": {
    url: "https://queue.fal.run/fal-ai/birefnet/v2",
    body: (dataUrl) => ({
      image_url: dataUrl,
      model: "Portrait",
      operating_resolution: "2048x2048",
      output_format: "png",
      output_mask: false,
      refine_foreground: true,
    }),
  },
  "bria-rmbg-2": {
    url: "https://queue.fal.run/fal-ai/bria/background/remove",
    body: (dataUrl) => ({ image_url: dataUrl }),
  },
  "pixelcut": {
    url: "https://queue.fal.run/pixelcut/background-removal",
    body: (dataUrl) => ({ image_url: dataUrl, output_format: "rgba" }),
  },
  "ben-v2": {
    url: "https://queue.fal.run/fal-ai/ben/v2/image",
    body: (dataUrl) => ({ image_url: dataUrl }),
  },
};

const DEFAULT_BG_REMOVER: BgRemoverId = "pixelcut";

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

// Map our internal model IDs → native Gemini model identifiers.
// Nano Banana models call the Google Generative Language API directly using GOOGLE_AI_API_KEY.
const NANO_BANANA_MAP: Record<string, string> = {
  "nano-banana": "gemini-2.5-flash-image",
  "nano-banana-pro": "gemini-3-pro-image-preview",
};

function isNanoBanana(model: string): boolean {
  return model in NANO_BANANA_MAP;
}

// GPT Image 2.5 (Flare) — OpenAI's fastest high-quality image model.
// Docs: /v1/images/generations + /v1/images/edits, quality low|medium|high|xhigh|max|auto,
// native transparent background with output_format png.
const GPT_IMAGE_2_5_MODELS = new Set(["gpt-image-2.5-flare", "gpt-image-2.5-sunburst", "gpt-image-2.6-flare", "gpt-image-2.6-sunburst"]);

function isGptImage25(model: string): boolean {
  return GPT_IMAGE_2_5_MODELS.has(model);
}

function supportsTransparentBackground(model: string): boolean {
  // gpt-image-1 and the gpt-image-2.5 family support native transparent backgrounds.
  // Everything else (gpt-image-2, nano-banana*) is generated on white,
  // then cleaned up by the FAL background remover.
  return model === "gpt-image-1" || isGptImage25(model);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function removeBackgroundWithFal(
  imageBytes: Uint8Array,
  removerId: BgRemoverId = DEFAULT_BG_REMOVER,
): Promise<Uint8Array | null> {
  const FAL_KEY = Deno.env.get("FAL_KEY");
  if (!FAL_KEY) return null;

  const remover = BG_REMOVERS[removerId] ?? BG_REMOVERS[DEFAULT_BG_REMOVER];
  const dataUrl = `data:image/png;base64,${bytesToBase64(imageBytes)}`;

  const submitRes = await fetch(remover.url, {
    method: "POST",
    headers: {
      "Authorization": `Key ${FAL_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(remover.body(dataUrl)),
    signal: AbortSignal.timeout(20_000),
  }).catch((e) => {
    console.error(`bg-remover[${removerId}] submit threw:`, e?.message);
    return null;
  });

  if (!submitRes || !submitRes.ok) {
    if (submitRes) console.error(`bg-remover[${removerId}] submit failed:`, submitRes.status, await submitRes.text());
    return null;
  }

  const submitData = await submitRes.json();
  const statusUrl: string | undefined = submitData?.status_url;
  const responseUrl: string | undefined = submitData?.response_url;
  if (!statusUrl || !responseUrl) return null;

  const start = Date.now();
  // Hard cap at 30s — leaves headroom under the 150s platform timeout
  while (Date.now() - start < 30_000) {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    const statusRes = await fetch(statusUrl, {
      headers: { "Authorization": `Key ${FAL_KEY}` },
      signal: AbortSignal.timeout(8_000),
    }).catch(() => null);
    if (!statusRes || !statusRes.ok) continue;
    const statusData = await statusRes.json();
    if (statusData?.status === "COMPLETED") break;
    if (statusData?.status === "FAILED" || statusData?.status === "ERROR") {
      console.error(`bg-remover[${removerId}] job failed:`, statusData);
      return null;
    }
  }

  const resultRes = await fetch(responseUrl, {
    headers: { "Authorization": `Key ${FAL_KEY}` },
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!resultRes || !resultRes.ok) return null;
  const result = await resultRes.json();
  // Different models put the resulting image at slightly different paths.
  const outUrl: string | undefined =
    result?.image?.url ?? result?.images?.[0]?.url ?? result?.output?.url;
  if (!outUrl) {
    console.error(`bg-remover[${removerId}] no image in result:`, JSON.stringify(result).slice(0, 500));
    return null;
  }

  const pngRes = await fetch(outUrl);
  if (!pngRes.ok) return null;
  return new Uint8Array(await pngRes.arrayBuffer());
}

function detectContentPolicyError(text: string, status: number): string | null {
  const t = (text || "").toLowerCase();
  const policyHints = ["content_policy","content policy","safety system","moderation_blocked","was rejected","not allowed","violates","violation","copyright","intellectual property","trademark","public figure","celebrity","nsfw","sexual","minor","child","violence","hateful","harassment","self-harm","weapon","disallowed","rejected by the safety","safety filter","image_generation_user_error"];
  if (policyHints.some((h) => t.includes(h))) {
    if (t.includes("copyright") || t.includes("trademark") || t.includes("intellectual property") || t.includes("public figure") || t.includes("celebrity")) {
      return "Your prompt was refused for likely copyright or trademark reasons. Try describing the subject in your own words.";
    }
    return "Your prompt was refused by the AI's safety system. Try rephrasing without sensitive content.";
  }
  if (status === 400 && (t.includes("invalid_request") || t.includes("bad request"))) {
    return "Your prompt was rejected. Try rephrasing or simplifying it.";
  }
  return null;
}

function detectUserCorrectableOpenAiError(text: string, status: number): string | null {
  const t = (text || "").toLowerCase();
  const policyMsg = detectContentPolicyError(text, status);
  if (policyMsg) return policyMsg;
  if (t.includes("invalid_image_file") || t.includes("invalid image file") || t.includes("invalid image") || t.includes("image file or mode")) {
    return "The reference image couldn't be used. Try uploading a standard PNG or JPG image, or remove the reference image and generate again.";
  }
  return null;
}

function dataUrlToBlob(dataUrl: string): { blob: Blob; filename: string } {
  const m = dataUrl.match(/^data:(.+?);base64,(.+)$/);
  if (!m) throw new Error("Invalid data URL");
  const mime = m[1];
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
  return { blob: new Blob([bytes], { type: mime }), filename: `reference.${ext}` };
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Call the native Google Gemini API (Nano Banana) to generate or edit an image.
// Uses GOOGLE_AI_API_KEY directly — does NOT route through the Lovable AI Gateway.
async function callNanoBanana(opts: {
  apiKey: string;
  providerModel: string;
  prompt: string;
  refDataUrls: string[];
}): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; status: number; text: string }> {
  const parts: any[] = [{ text: opts.prompt }];
  for (const url of opts.refDataUrls) {
    const m = url.match(/^data:(.+?);base64,(.+)$/);
    if (!m) continue;
    parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
  }
  const body = {
    contents: [{ role: "user", parts }],
    generationConfig: {
      responseModalities: ["IMAGE", "TEXT"],
    },
  };
  const url = `${GEMINI_API_BASE}/${opts.providerModel}:generateContent?key=${opts.apiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    // Nano Banana Pro can be slow — cap at 110s so bg-removal still has budget
    signal: AbortSignal.timeout(110_000),
  }).catch((e) => ({ ok: false, status: 504, text: async () => `Upstream timeout: ${e?.message ?? e}` } as any));
  if (!res.ok) {
    const text = typeof res.text === "function" ? await res.text() : "";
    return { ok: false, status: res.status ?? 504, text };
  }
  const data = await res.json();
  const candidateParts: any[] = data?.candidates?.[0]?.content?.parts ?? [];
  const imagePart = candidateParts.find((p: any) => p?.inlineData?.data);
  if (!imagePart) {
    const finishReason = data?.candidates?.[0]?.finishReason;
    const safety = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.safetyRatings;
    return {
      ok: false,
      status: 502,
      text: `Nano Banana returned no image (finishReason=${finishReason}, safety=${JSON.stringify(safety ?? null)})`,
    };
  }
  const bin = atob(imagePart.inlineData.data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { ok: true, bytes };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { prompt, style, referenceImage, referenceImages, model: requestedModel, bgRemover: requestedBgRemover, customStylePrompt } = await req.json();
    const bgRemover: BgRemoverId =
      (typeof requestedBgRemover === "string" && requestedBgRemover in BG_REMOVERS)
        ? (requestedBgRemover as BgRemoverId)
        : DEFAULT_BG_REMOVER;

    if (!prompt || typeof prompt !== "string" || prompt.trim().length === 0) {
      return jsonResponse({ error: "Prompt is required" }, 400);
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Load app config
    const { data: cfg } = await adminClient.from("app_config").select("key,value");
    const config: Record<string, any> = {};
    (cfg ?? []).forEach((r: any) => { config[r.key] = r.value; });
    const guestFreeLimit: number = Number(config.guest_free_generations ?? 1);
    const modelCosts: Record<string, number> = config.model_costs ?? {
      "gpt-image-2.5-flare": 15,
      "gpt-image-2.5-sunburst": 25,
      "gpt-image-2.6-flare": 15,
      "gpt-image-2.6-sunburst": 25,
      "gpt-image-1": 50,
      "gpt-image-2": 10,
      "nano-banana": 10,
      "nano-banana-pro": 80,
    };
    const defaultModel: string = config.default_model ?? "gpt-image-2.6-sunburst";
    const model = (typeof requestedModel === "string" && modelCosts[requestedModel]) ? requestedModel : defaultModel;
    const cost = modelCosts[model] ?? 50;

    // Detect user vs guest
    const authHeader = req.headers.get("Authorization");
    let userId: string | null = null;
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7);
      const { data } = await adminClient.auth.getUser(token);
      if (data?.user) userId = data.user.id;
    }

    let guestHash: string | null = null;
    if (!userId) {
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
      const fp = req.headers.get("x-fingerprint") ?? "no-fp";
      guestHash = await sha256Hex(`${ip}::${fp}`);

      const { data: usage } = await adminClient
        .from("guest_usage")
        .select("generations_used")
        .eq("identifier_hash", guestHash)
        .maybeSingle();

      const used = usage?.generations_used ?? 0;
      if (used >= guestFreeLimit) {
        return jsonResponse({
          error: "guest_limit_reached",
          message: `You've used your ${guestFreeLimit} free generation${guestFreeLimit === 1 ? "" : "s"}. Create a free account to get ${Number(config.signup_bonus_credits ?? 150)} credits free!`,
          requiresAuth: true,
        }, 402);
      }
    } else {
      const { data: ok, error: rpcErr } = await adminClient.rpc("consume_credits", {
        _user_id: userId,
        _amount: cost,
        _reason: `generation:${model}`,
        _metadata: { style, model },
      });
      if (rpcErr) {
        console.error("consume_credits error:", rpcErr);
        return jsonResponse({ error: "Credit check failed" }, 500);
      }
      if (!ok) {
        return jsonResponse({
          error: "insufficient_credits",
          message: `You need ${cost} credits for this generation. Top up to continue.`,
          requiresCredits: true,
        }, 402);
      }
    }

    // Validate ref images (accept legacy single referenceImage and new referenceImages[])
    const refDataUrls: string[] = [];
    const candidates: unknown[] = Array.isArray(referenceImages)
      ? referenceImages
      : referenceImage
      ? [referenceImage]
      : [];
    if (candidates.length > 8) {
      return jsonResponse({ error: "Too many reference images (max 8)" }, 400);
    }
    for (const c of candidates) {
      if (typeof c !== "string") return jsonResponse({ error: "Invalid referenceImages entry" }, 400);
      const m = c.match(/^data:(.+?);base64,(.+)$/);
      if (!m) return jsonResponse({ error: "referenceImages entries must be data URLs" }, 400);
      if (m[2].length * 0.75 > 4 * 1024 * 1024) return jsonResponse({ error: "Reference image too large (max 4MB)" }, 400);
      refDataUrls.push(c);
    }

    const styleKey = typeof style === "string" && STYLE_TEMPLATES[style] ? style : "inkpunk";
    // Per-model background-rule swap: gpt-image-1 natively supports alpha so we
    // ask for true transparency; every other model produces opaque output, so we
    // explicitly request a flat pure-white background that the FAL background
    // remover will strip after generation. This avoids contradictory instructions.
    const transparentSupported = supportsTransparentBackground(model);
    const backgroundRule = transparentSupported ? TRANSPARENT_RULE : WHITE_BG_RULE;

    // Custom style: always run the user's style prompt through Gemini Flash Lite
    // first so we send a richer, more concrete style brief to the image model.
    let styleLayer = "";
    if (styleKey === "custom") {
      const rawStyle = typeof customStylePrompt === "string" ? customStylePrompt.trim() : "";
      if (!rawStyle) {
        return jsonResponse({ error: "Custom style requires a style prompt" }, 400);
      }
      const geminiKey = Deno.env.get("GOOGLE_AI_API_KEY");
      styleLayer = geminiKey
        ? await improveStyleBriefWithGemini(rawStyle, geminiKey)
        : rawStyle;
    }

    const renderPrompt = STYLE_TEMPLATES[styleKey]
      .replace("{user_prompt}", prompt.trim())
      .replace("{style_layer}", styleLayer)
      .replace("{background_rule}", backgroundRule);

    let imageBytes: Uint8Array | null = null;
    let providerStatus = 200;
    let providerErrText = "";
    const generationStartedAt = performance.now();

    if (isNanoBanana(model)) {
      // ---- Native Google Gemini API path (Nano Banana) ----
      const GOOGLE_AI_API_KEY = Deno.env.get("GOOGLE_AI_API_KEY");
      if (!GOOGLE_AI_API_KEY) {
        if (userId) await adminClient.rpc("grant_credits", { _user_id: userId, _amount: cost, _reason: "refund:no_api_key", _metadata: {} });
        return jsonResponse({ error: "GOOGLE_AI_API_KEY is not configured" }, 500);
      }
      const result = await callNanoBanana({
        apiKey: GOOGLE_AI_API_KEY,
        providerModel: NANO_BANANA_MAP[model],
        prompt: renderPrompt,
        refDataUrls,
      });
      if (result.ok) {
        imageBytes = result.bytes;
      } else {
        providerStatus = result.status;
        providerErrText = result.text;
      }
    } else {
      // ---- OpenAI Images API path (gpt-image-*) ----
      const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
      if (!OPENAI_API_KEY) {
        if (userId) await adminClient.rpc("grant_credits", { _user_id: userId, _amount: cost, _reason: "refund:no_api_key", _metadata: {} });
        return jsonResponse({ error: "OPENAI_API_KEY is not configured" }, 500);
      }

      let openaiRes: Response | null = null;
      try {
        // gpt-image-2.5 adds xhigh/max quality tiers and defaults to `auto`; we pin
        // `high` for consistent print-grade detail without max's latency/cost.
        const extraParams: Record<string, string> = isGptImage25(model)
          ? { quality: "high", output_format: "png" }
          : {};

        if (refDataUrls.length > 0) {
          const form = new FormData();
          form.append("model", model);
          form.append("prompt", renderPrompt);
          form.append("size", "1024x1024");
          if (transparentSupported) form.append("background", "transparent");
          form.append("n", "1");
          Object.entries(extraParams).forEach(([k, v]) => form.append(k, v));
          refDataUrls.forEach((url, i) => {
            const { blob, filename } = dataUrlToBlob(url);
            const named = new File([blob], `reference-${i}.${filename.split(".").pop()}`, { type: blob.type });
            form.append("image[]", named);
          });
          openaiRes = await fetch(OPENAI_EDIT_URL, {
            method: "POST",
            headers: { "Authorization": `Bearer ${OPENAI_API_KEY}` },
            body: form,
            signal: AbortSignal.timeout(110_000),
          });
        } else {
          openaiRes = await fetch(OPENAI_GENERATE_URL, {
            method: "POST",
            headers: { "Authorization": `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              model,
              prompt: renderPrompt,
              size: "1024x1024",
              n: 1,
              ...(transparentSupported ? { background: "transparent" } : {}),
              ...extraParams,
            }),
            signal: AbortSignal.timeout(110_000),
          });
        }
      } catch (e: any) {
        providerStatus = 504;
        providerErrText = `OpenAI request timed out or failed: ${e?.message ?? e}`;
        console.error(providerErrText);
      }

      if (openaiRes && !openaiRes.ok) {
        providerStatus = openaiRes.status;
        providerErrText = await openaiRes.text();
        const requestId = openaiRes.headers.get("x-request-id");
        console.error("OpenAI error:", providerStatus, "x-request-id:", requestId, providerErrText);
        providerErrText = `[x-request-id: ${requestId ?? "none"}] ${providerErrText}`;
      } else if (openaiRes) {
        const result = await openaiRes.json();
        const item = result?.data?.[0];
        const b64: string | undefined = item?.b64_json;
        const remoteUrl: string | undefined = item?.url;
        if (b64) {
          const bin = atob(b64);
          imageBytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) imageBytes[i] = bin.charCodeAt(i);
        } else if (remoteUrl) {
          const r = await fetch(remoteUrl);
          if (r.ok) imageBytes = new Uint8Array(await r.arrayBuffer());
        }
      }
    }

    // Provider error → refund + log + respond
    if (!imageBytes) {
      const failureDurationMs = Math.round(performance.now() - generationStartedAt);
      if (userId) {
        await adminClient.rpc("grant_credits", {
          _user_id: userId, _amount: cost,
          _reason: "refund:generation_failed", _metadata: { status: providerStatus, model },
        });
      }
      await adminClient.from("generations").insert({
        user_id: userId, guest_hash: guestHash, model, style: styleKey, prompt: prompt.trim(),
        credits_cost: 0, success: false,
        error: providerErrText.slice(0, 800),
        duration_ms: failureDurationMs,
        reference_count: refDataUrls.length,
      });

      const provider = isNanoBanana(model) ? "gemini" : "openai";
      const baseDetails = providerErrText.slice(0, 400);

      if (providerStatus === 429) {
        return jsonResponse({
          error: "Rate limit hit",
          message: provider === "gemini"
            ? "Google Gemini is rate-limiting requests for this model right now."
            : "OpenAI is rate-limiting requests for this model right now.",
          suggestion: "Wait 30–60 seconds and try again, or switch to a different model in the picker.",
          provider, model, status: 429, details: baseDetails,
        }, 429);
      }
      if (providerStatus === 402 || providerStatus === 403) {
        return jsonResponse({
          error: "Provider quota / billing issue",
          message: provider === "gemini"
            ? "The Google Gemini API key is out of quota or not authorized for this model."
            : "The OpenAI API key is out of quota or not authorized for this model.",
          suggestion: provider === "gemini"
            ? "Top up the Google AI billing for the GOOGLE_AI_API_KEY, or switch to a GPT Image model."
            : "Top up the OpenAI billing for the OPENAI_API_KEY, or switch to a Nano Banana model.",
          provider, model, status: providerStatus, details: baseDetails,
        }, 402);
      }
      if (providerStatus === 401) {
        return jsonResponse({
          error: "Provider authentication failed",
          message: provider === "gemini"
            ? "GOOGLE_AI_API_KEY was rejected by Google."
            : "OPENAI_API_KEY was rejected by OpenAI.",
          suggestion: "Update the API key in project secrets and try again.",
          provider, model, status: 401, details: baseDetails,
        }, 502);
      }
      const userCorrectableMsg = detectUserCorrectableOpenAiError(providerErrText, providerStatus);
      if (userCorrectableMsg) {
        return jsonResponse({
          error: "Prompt was rejected",
          message: userCorrectableMsg,
          suggestion: "Rephrase your prompt or remove the reference image and try again.",
          provider, model, status: providerStatus, details: baseDetails,
          userError: true,
        }, 200);
      }
      if (provider === "gemini" && /no image|safety|finishReason/i.test(providerErrText)) {
        return jsonResponse({
          error: "Gemini returned no image",
          message: "Gemini refused to generate an image for this prompt — usually a safety filter or unsupported request.",
          suggestion: "Try a less sensitive prompt, switch style, or use GPT Image 1 / 2 for this one.",
          provider, model, status: providerStatus || 502, details: baseDetails,
        }, 200);
      }
      return jsonResponse({
        error: "Image generation failed",
        message: `The ${provider === "gemini" ? "Gemini" : "OpenAI"} API returned an unexpected error (HTTP ${providerStatus}).`,
        suggestion: "Try again, switch to another model, or simplify your prompt.",
        provider, model, status: providerStatus, details: baseDetails,
      }, 502);
    }

    const successDurationMs = Math.round(performance.now() - generationStartedAt);

    // Always upload to storage so we have a stable URL.
    const folder = userId ?? `guest/${guestHash ?? "anon"}`;
    const fileId = crypto.randomUUID();

    // Keep the pre-removal version when we know the model emits backgrounds.
    let originalImageUrl: string | null = null;
    let originalStoragePath: string | null = null;
    const originalBytes = transparentSupported ? null : imageBytes;

    if (!transparentSupported) {
      const processed = await removeBackgroundWithFal(imageBytes, bgRemover);
      if (processed) {
        imageBytes = processed;
      } else {
        console.error("background removal unavailable; returning unprocessed image for model", model);
      }
    }

    let storagePath: string | null = null;
    let publicImageUrl: string | null = null;
    {
      storagePath = `${folder}/${fileId}.png`;
      const { error: upErr } = await adminClient.storage
        .from("generations")
        .upload(storagePath, imageBytes, { contentType: "image/png", upsert: false });
      if (upErr) {
        console.error("storage upload error:", upErr);
        storagePath = null;
      } else {
        const { data: pub } = adminClient.storage.from("generations").getPublicUrl(storagePath);
        publicImageUrl = pub.publicUrl;
      }
    }

    // Upload the original (with-background) version too if we have one and it differs.
    if (originalBytes) {
      originalStoragePath = `${folder}/${fileId}-original.png`;
      const { error: upErr } = await adminClient.storage
        .from("generations")
        .upload(originalStoragePath, originalBytes, { contentType: "image/png", upsert: false });
      if (upErr) {
        console.error("storage upload error (original):", upErr);
        originalStoragePath = null;
      } else {
        const { data: pub } = adminClient.storage.from("generations").getPublicUrl(originalStoragePath);
        originalImageUrl = pub.publicUrl;
      }
    }

    // Upload reference images (already client-side downscaled JPEGs) so we can
    // showcase them on the home page hero and in admin views. Best-effort —
    // failures here must not break the generation flow.
    const referenceImageUrls: string[] = [];
    const referenceStoragePaths: string[] = [];
    for (let i = 0; i < refDataUrls.length; i++) {
      try {
        const { blob, filename } = dataUrlToBlob(refDataUrls[i]);
        const ext = (filename.split(".").pop() || "jpg").toLowerCase();
        const refPath = `${folder}/${fileId}-ref-${i}.${ext}`;
        const refBytes = new Uint8Array(await blob.arrayBuffer());
        const { error: refErr } = await adminClient.storage
          .from("generations")
          .upload(refPath, refBytes, { contentType: blob.type || "image/jpeg", upsert: false });
        if (refErr) {
          console.error("storage upload error (reference)", i, refErr);
          continue;
        }
        const { data: pub } = adminClient.storage.from("generations").getPublicUrl(refPath);
        referenceImageUrls.push(pub.publicUrl);
        referenceStoragePaths.push(refPath);
      } catch (e) {
        console.error("reference upload failed", i, e);
      }
    }

    const imageUrl = publicImageUrl ?? `data:image/png;base64,${bytesToBase64(imageBytes)}`;

    if (!imageUrl) {
      if (userId) await adminClient.rpc("grant_credits", { _user_id: userId, _amount: cost, _reason: "refund:no_image", _metadata: {} });
      return jsonResponse({ error: "Image generation: no image returned" }, 502);
    }

    // Track guest usage
    if (guestHash) {
      const { data: existing } = await adminClient
        .from("guest_usage")
        .select("generations_used")
        .eq("identifier_hash", guestHash)
        .maybeSingle();
      const nextCount = (existing?.generations_used ?? 0) + 1;
      await adminClient.from("guest_usage").upsert({
        identifier_hash: guestHash,
        generations_used: nextCount,
        last_seen_at: new Date().toISOString(),
      }, { onConflict: "identifier_hash" });
    }

    await adminClient.from("generations").insert({
      user_id: userId, guest_hash: guestHash, model, style: styleKey, prompt: prompt.trim(),
      credits_cost: userId ? cost : 0, success: true,
      image_url: publicImageUrl,
      storage_path: storagePath,
      original_image_url: originalImageUrl,
      original_storage_path: originalStoragePath,
      reference_image_urls: referenceImageUrls,
      reference_storage_paths: referenceStoragePaths,
      duration_ms: successDurationMs,
      reference_count: refDataUrls.length,
    });

    let balance: number | null = null;
    if (userId) {
      const { data: bal } = await adminClient.from("credit_balances").select("balance").eq("user_id", userId).maybeSingle();
      balance = bal?.balance ?? 0;
    }

    return jsonResponse({
      imageUrl,
      originalImageUrl,
      balance,
      cost,
      model,
      durationMs: successDurationMs,
    });
  } catch (e) {
    console.error("generate-design error:", e);
    return jsonResponse({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});
