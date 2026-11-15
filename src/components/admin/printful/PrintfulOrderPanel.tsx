import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Loader2, Send, RefreshCw } from "lucide-react";
import { callPrintful } from "./AdminPrintful";

const pick = (a: any, ...keys: string[]) => keys.map((k) => a?.[k]).find((v) => v) ?? "";

/** Builds a Printful draft from an order. Only items linked to a Printful variant AND with a design file can be sent. */
const PrintfulOrderPanel = ({ order, onDone }: { order: any; onDone: () => void }) => {
  const [lines, setLines] = useState<{ label: string; ok: boolean; why?: string; item?: any }[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const items = order.items ?? [];
      const ids = items.map((i: any) => i.id).filter(Boolean);
      const { data: prods } = await supabase.from("products").select("id, slug").or(`id.in.(${ids.filter((x: string) => /^[0-9a-f-]{36}$/.test(x)).join(",") || "00000000-0000-0000-0000-000000000000"}),slug.in.(${ids.map((x: string) => `"${x}"`).join(",") || '""'})`);
      const prodIds = (prods ?? []).map((p) => p.id);
      const { data: maps } = prodIds.length ? await supabase.from("product_printful_map").select("*").in("product_id", prodIds) : { data: [] as any[] };
      setLines(items.map((it: any) => {
        const prod = (prods ?? []).find((p) => p.id === it.id || p.slug === it.id);
        const map = (maps ?? []).find((m: any) => m.product_id === prod?.id);
        const label = `${it.quantity}× ${it.name} (${it.size}${it.color ? ", " + it.color : ""})`;
        if (!map) return { label, ok: false, why: "not linked to Printful" };
        const v = (map.variants as any[]).find((x) => x.size === it.size && (!it.color || x.color?.toLowerCase() === String(it.color).toLowerCase()));
        if (!v) return { label, ok: false, why: "size/color not in linked variants" };
        if (!it.designUrl) return { label, ok: false, why: "no print file" };
        return { label, ok: true, item: { variant_id: v.catalog_variant_id, quantity: it.quantity, retail_price: String(it.price), name: it.name, files: [{ type: map.placement === "back" ? "back" : "default", url: it.designUrl }] } };
      }));
    })();
  }, [order]);

  const a = order.shipping_address ?? {};
  const recipient = {
    name: pick(a, "name", "full_name") || order.customer_name, email: order.customer_email,
    address1: pick(a, "address1", "address", "line1", "street"), address2: pick(a, "address2", "line2"),
    city: pick(a, "city"), zip: pick(a, "zip", "postal_code", "postcode"), state_code: pick(a, "state_code", "state"),
    country_code: String(pick(a, "country_code", "country")).toUpperCase().slice(0, 2), phone: pick(a, "phone"),
  };
  const addrOk = recipient.name && recipient.address1 && recipient.city && recipient.country_code.length === 2;

  const send = async () => {
    setBusy(true);
    try {
      const r = await callPrintful("draft_order", { storeId: localStorage.getItem("pf_store") || undefined,
        params: { orderId: order.id, external_id: order.id.replace(/-/g, "").slice(0, 32), recipient, items: lines!.filter((l) => l.ok).map((l) => l.item) } });
      if (r?.error) throw new Error(r.error);
      toast.success(`Draft #${r.order.id} created in Printful — confirm it there or here once paid`);
      onDone();
    } catch (e: any) { toast.error(e.message ?? "Failed"); }
    setBusy(false);
  };

  const refresh = async () => {
    setBusy(true);
    try { await callPrintful("order_status", { storeId: localStorage.getItem("pf_store") || undefined, params: { orderId: order.id, printfulOrderId: order.printful_order_id } }); onDone(); }
    catch (e: any) { toast.error(e.message); }
    setBusy(false);
  };

  if (order.printful_order_id) return (
    <div className="flex items-center gap-2 text-xs">
      <span>Printful #{order.printful_order_id} · <b className="capitalize">{order.printful_status ?? "draft"}</b></span>
      <Button size="sm" variant="outline" className="h-7" onClick={refresh} disabled={busy}><RefreshCw className="w-3 h-3" /></Button>
    </div>
  );
  if (!lines) return <Loader2 className="w-4 h-4 animate-spin" />;
  const ready = lines.some((l) => l.ok) && addrOk;
  return (
    <div className="space-y-2 text-xs">
      <h4 className="font-display uppercase text-muted-foreground">Printful</h4>
      <ul className="space-y-0.5">{lines.map((l, i) => <li key={i} className={l.ok ? "" : "text-muted-foreground"}>{l.ok ? "✓" : "✗"} {l.label}{l.why && ` — ${l.why}`}</li>)}</ul>
      {!addrOk && <p className="text-muted-foreground">✗ Shipping address is missing name, street, city or country code.</p>}
      <Button size="sm" variant="jinn" disabled={!ready || busy} onClick={send}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 mr-1" />} Send as draft</Button>
    </div>
  );
};

export default PrintfulOrderPanel;
