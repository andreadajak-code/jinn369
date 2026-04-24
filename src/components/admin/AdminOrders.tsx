import { useEffect, useState, Fragment as FragmentRow } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

interface Order {
  id: string; customer_name: string; customer_email: string; total: number;
  status: string; items: any[]; created_at: string; shipping_address: any; notes: string;
}

const STATUSES = ["pending", "confirmed", "shipped", "delivered", "cancelled"];

const AdminOrders = () => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = async () => {
    const { data, error } = await supabase.from("orders").select("*").order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    setOrders((data ?? []) as any);
  };
  useEffect(() => { load(); }, []);

  const updateStatus = async (id: string, status: string) => {
    // Use RPC-like insert? Simpler: direct update because admin RLS allows it.
    const { error } = await supabase.from("orders").update({ status, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Updated");
    load();
  };

  const filtered = filter === "all" ? orders : orders.filter(o => o.status === filter);

  return (
    <div className="space-y-4">
      <div className="flex gap-3 items-center">
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUSES.map(s => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
          </SelectContent>
        </Select>
        <span className="text-sm text-muted-foreground">{filtered.length} orders</span>
      </div>

      <div className="glass-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-card/60 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left p-3">Customer</th>
                <th className="text-left p-3">Date</th>
                <th className="text-right p-3">Items</th>
                <th className="text-right p-3">Total</th>
                <th className="text-left p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {filtered.map(o => (
                <FragmentRow key={o.id}>
                  <tr className="hover:bg-card/30 cursor-pointer" onClick={() => setExpanded(expanded === o.id ? null : o.id)}>
                    <td className="p-3">
                      <div className="font-medium">{o.customer_name || "—"}</div>
                      <div className="text-xs text-muted-foreground">{o.customer_email}</div>
                    </td>
                    <td className="p-3 text-xs">{new Date(o.created_at).toLocaleDateString()}</td>
                    <td className="p-3 text-right">{o.items?.length ?? 0}</td>
                    <td className="p-3 text-right font-display tabular-nums">€{Number(o.total).toFixed(2)}</td>
                    <td className="p-3" onClick={e => e.stopPropagation()}>
                      <Select value={o.status} onValueChange={(v) => updateStatus(o.id, v)}>
                        <SelectTrigger className="h-8 w-32"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {STATUSES.map(s => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </td>
                  </tr>
                  {expanded === o.id && (
                    <tr className="bg-card/20">
                      <td colSpan={5} className="p-4">
                        <div className="grid md:grid-cols-2 gap-4 text-xs">
                          <div>
                            <h4 className="font-display uppercase text-muted-foreground mb-1">Items</h4>
                            <ul className="space-y-1">
                              {(o.items ?? []).map((it: any, i: number) => (
                                <li key={i}>{it.quantity}× {it.name} ({it.size}, {it.color}) — €{Number(it.price).toFixed(2)}</li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <h4 className="font-display uppercase text-muted-foreground mb-1">Shipping</h4>
                            <pre className="whitespace-pre-wrap text-xs">{JSON.stringify(o.shipping_address ?? {}, null, 2)}</pre>
                            {o.notes && <><h4 className="font-display uppercase text-muted-foreground mt-2 mb-1">Notes</h4><p>{o.notes}</p></>}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </FragmentRow>
              ))}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && <p className="p-6 text-center text-muted-foreground text-sm">No orders.</p>}
      </div>
    </div>
  );
};

export default AdminOrders;
