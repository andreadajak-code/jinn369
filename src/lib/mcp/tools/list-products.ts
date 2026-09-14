import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "list_products",
  title: "List products",
  description:
    "List the Jinn store products available for a design, with price, collection, sizes, colors and stock status.",
  inputSchema: {
    collection: z.string().trim().min(1).optional().describe("Optional collection slug filter."),
    limit: z.number().int().min(1).max(100).default(50).describe("How many products to return."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ collection, limit }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const supabase = supabaseForUser(ctx);
    let query = supabase
      .from("products")
      .select("id, slug, name, description, price, collection, sizes, colors, stock_status, image_url")
      .order("sort_order", { ascending: true })
      .limit(limit);
    if (collection) query = query.eq("collection", collection);
    const { data, error } = await query;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { products: data ?? [] },
    };
  },
});
