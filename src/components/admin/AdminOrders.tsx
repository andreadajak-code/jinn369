import { useEffect, useState, Fragment as FragmentRow } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ChevronDown } from "lucide-react";
import PrintfulOrderPanel from "./printful/PrintfulOrderPanel";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

interface Order {
  id: string; customer_name: string; customer_email: string; total: number;
  status: string; items: any[]; printful_order_id?: number | null; printful_status?: string | null; created_at: string; shipping_address: any; notes: string;
}

const STATUSES = ["pending", "confirmed", "shipped", "delivered", "cancelled"];

const statusColor = (s: string) => {
  switch (s) {
    case "pending": return "bg-yellow-500/20 text-yellow-400";
    case "confirmed": return "bg-blue-500/20 text-blue-400";
    case "shipped": return "bg-violet-500/20 text-violet-400";
    case "delivered": return "bg-emerald-500/20 text-emerald-400";
    case "cancelled": return "bg-red-500/20 text-red-400";
    default: return "bg-secondary";
  }
};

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
    const { error } = await supabase.from("orders").update({ status, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Updated");
    load();
  };

  const filtered = filter === "all" ? orders : orders.filter(o => o.status === filter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-center">
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-full sm:w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUSES.map(s => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
          </SelectContent>
        </Select>
        <span className="text-sm text-muted-foreground">{filtered.length} orders</span>
      </div>

      {/* Mobile cards */}
      <div className="space-y-2 sm:hidden">
        {filtered.map(o => {
          const isOpen = expanded === o.id;
          return (
            <div key={o.id} className="glass-card rounded-2xl p-3">
              <button className="w-full text-left" onClick={() => setExpanded(isOpen ? null : o.id)}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium truncate">{o.customer_name || "—"}</div>
                    <div className="text-xs text-muted-foreground truncate">{o.customer_email}</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">{new Date(o.created_at).toLocaleDateString()} · {o.items?.length ?? 0} items</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-display tabular-nums">€{Number(o.total).toFixed(2)}</div>
                    <span className={`inline-block mt-1 text-[10px] px-2 py-0.5 rounded-full capitalize ${statusColor(o.status)}`}>{o.status}</span>
                  </div>
                </div>
              </button>
              {isOpen && (
                <div className="mt-3 pt-3 border-t border-border/30 space-y-3 text-xs">
                  <Select value={o.status} onValueChange={(v) => updateStatus(o.id, v)}>
                    <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {STATUSES.map(s => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
                    </SelectContent>
                  </Select>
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
                    <pre className="whitespace-pre-wrap text-[10px] bg-card/50 rounded-lg p-2">{JSON.stringify(o.shipping_address ?? {}, null, 2)}</pre>
                    {o.notes && <><h4 className="font-display uppercase text-muted-foreground mt-2 mb-1">Notes</h4><p>{o.notes}</p></>}
                  </div>
                  <PrintfulOrderPanel order={o} onDone={load} />
                </div>
              )}
            </div>
          );
        })}
        {filtered.length === 0 && <p className="p-6 text-center text-muted-foreground text-sm">No orders.</p>}
      </div>

      {/* Desktop table */}
      <div className="hidden sm:block glass-card rounded-2xl overflow-hidden">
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
                          <div className="md:col-span-2"><PrintfulOrderPanel order={o} onDone={load} /></div>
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
