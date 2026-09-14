import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "list_my_designs",
  title: "List my designs",
  description:
    "List the signed-in user's generated Jinn designs with prompt, style, model, image URL and credit cost.",
  inputSchema: {
    limit: z.number().int().min(1).max(50).default(10).describe("How many designs to return."),
    successOnly: z.boolean().default(true).describe("Only return generations that succeeded."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ limit, successOnly }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const supabase = supabaseForUser(ctx);
    let query = supabase
      .from("generations")
      .select("id, created_at, prompt, style, model, image_url, credits_cost, success, duration_ms")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (successOnly) query = query.eq("success", true);
    const { data, error } = await query;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { designs: data ?? [] },
    };
  },
});
