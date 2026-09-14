import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listMyDesigns from "./tools/list-my-designs";
import getCreditBalance from "./tools/get-credit-balance";
import listCreditHistory from "./tools/list-credit-history";
import listProducts from "./tools/list-products";
import listMyOrders from "./tools/list-my-orders";

const projectRef = import.meta.env.VITE_SUPABASE_PROJECT_ID ?? "project-ref-unset";

export default defineMcp({
  name: "jinn",
  title: "Jinn",
  version: "0.1.0",
  instructions:
    "Tools for Jinn, an AI design and print-on-demand store. Use `list_my_designs` to read the signed-in user's generated designs, `get_credit_balance` and `list_credit_history` for their credits, `list_products` for the store catalogue, and `list_my_orders` for their orders.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [listMyDesigns, getCreditBalance, listCreditHistory, listProducts, listMyOrders],
});
