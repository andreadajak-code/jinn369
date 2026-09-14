import { defineTool } from "@lovable.dev/mcp-js";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "get_credit_balance",
  title: "Get credit balance",
  description: "Get the signed-in user's Jinn credit balance and lifetime purchased/spent totals.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_input, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const supabase = supabaseForUser(ctx);
    const { data, error } = await supabase
      .from("credit_balances")
      .select("balance, lifetime_purchased, lifetime_spent, updated_at")
      .eq("user_id", ctx.getUserId())
      .maybeSingle();
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    const balance = data ?? { balance: 0, lifetime_purchased: 0, lifetime_spent: 0 };
    return {
      content: [{ type: "text", text: JSON.stringify(balance, null, 2) }],
      structuredContent: { balance },
    };
  },
});
