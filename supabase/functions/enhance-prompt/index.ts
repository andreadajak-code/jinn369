// Enhances a short user prompt into a richer, more descriptive one using
// Google's fastest Gemini model (gemini-2.5-flash-lite), via GOOGLE_AI_API_KEY
// directly — NOT the Lovable AI Gateway. Returns plain text.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const GEMINI_MODEL = "gemini-2.5-flash-lite";
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const SYSTEM_INSTRUCTION = `You rewrite short user prompts into vivid, concrete, image-generation-ready prompts for an apparel print-on-demand graphic.

RULES:
- Keep the user's core subject, mood and intent intact — never change the topic.
- Add concrete visual detail: composition, pose, lighting, color hints, texture, focal point.
- Stay 1–3 sentences, under 80 words. No lists, no headings.
- Do NOT mention background, transparency, file format, resolution, "print-ready", style names, or art movements — those are handled separately.
- Do NOT add quotes, prefixes ("Sure!"), or explanations. Output ONLY the rewritten prompt.`;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { prompt } = await req.json();
    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return jsonResponse({ error: "Prompt is required" }, 400);
    }
    const GOOGLE_AI_API_KEY = Deno.env.get("GOOGLE_AI_API_KEY");
    if (!GOOGLE_AI_API_KEY) {
      return jsonResponse({ error: "GOOGLE_AI_API_KEY is not configured" }, 500);
    }

    const body = {
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents: [{ role: "user", parts: [{ text: prompt.trim() }] }],
      generationConfig: { temperature: 0.7, maxOutputTokens: 250 },
    };

    const res = await fetch(`${GEMINI_URL}?key=${GOOGLE_AI_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });

    if (!res.ok) {
      const text = await res.text();
      console.error("Gemini enhance error:", res.status, text);
      return jsonResponse({ error: "Enhancement failed", details: text.slice(0, 300) }, 502);
    }
    const data = await res.json();
    const enhanced: string | undefined = data?.candidates?.[0]?.content?.parts
      ?.map((p: any) => p?.text).filter(Boolean).join(" ").trim();
    if (!enhanced) {
      return jsonResponse({ error: "Gemini returned no text" }, 502);
    }
    return jsonResponse({ enhanced });
  } catch (e) {
    console.error("enhance-prompt error:", e);
    return jsonResponse({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});
