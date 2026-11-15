import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { DollarSign, Activity, Save, TrendingDown, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type ServiceCosts = Record<string, number>; // EUR cents per call
type WindowKey = "24h" | "7d" | "30d" | "all";

const WINDOWS: { key: WindowKey; label: string; hours: number | null }[] = [
  { key: "24h", label: "Last 24h", hours: 24 },
  { key: "7d", label: "Last 7 days", hours: 24 * 7 },
  { key: "30d", label: "Last 30 days", hours: 24 * 30 },
  { key: "all", label: "All time", hours: null },
];

// Friendly display name for a service key
const SERVICE_LABELS: Record<string, string> = {
  "gpt-image-2.6-flare": "Image · GPT Image 2.6 (Flare)",
  "gpt-image-2.6-sunburst": "Image · GPT Image 2.6 (Sunburst)",
  "gpt-image-2.5-flare": "Image · GPT Image 2.5 (Flare)",
  "gpt-image-2.5-sunburst": "Image · GPT Image 2.5 (Sunburst)",
  "gpt-image-1": "Image · GPT Image 1",
  "gpt-image-2": "Image · GPT Image 2",
  "nano-banana": "Image · Nano Banana",
  "nano-banana-pro": "Image · Nano Banana Pro",
  "bg_removal": "Background removal",
  "prompt_enhance": "Prompt enhancement",
};

// Parse a ledger reason like "generation:gpt-image-2", "bg_removal:pixelcut",
// "prompt_enhance", "refund:bg_removal:..." → returns the normalized service key
// or null if it's not a billable service call.
function reasonToServiceKey(reason: string): string | null {
  if (!reason) return null;
  if (reason.startsWith("refund:")) return null;
  if (reason.startsWith("generation:")) return reason.slice("generation:".length);
  if (reason.startsWith("bg_removal")) return "bg_removal";
  if (reason.startsWith("prompt_enhance")) return "prompt_enhance";
  return null;
}

const fmtEUR = (cents: number) =>
  `€${(cents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const AdminFinances = () => {
  const [windowKey, setWindowKey] = useState<WindowKey>("30d");
  const [serviceCosts, setServiceCosts] = useState<ServiceCosts>({});
  const [editingCosts, setEditingCosts] = useState<ServiceCosts | null>(null);
  const [savingCosts, setSavingCosts] = useState(false);

  // Aggregated counts per service
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);

  // Cumulative revenue (sum of orders.total minus cancelled)
  const [revenueCents, setRevenueCents] = useState(0);

  const load = async () => {
    setLoading(true);

    // 1. service_costs_eur_cents config
    const { data: cfgRow } = await supabase
      .from("app_config")
      .select("value")
      .eq("key", "service_costs_eur_cents")
      .maybeSingle();
    const sc = (cfgRow?.value as ServiceCosts) ?? {};
    setServiceCosts(sc);

    // 2. Ledger rows in window — count one "call" per negative entry
    const win = WINDOWS.find((w) => w.key === windowKey)!;
    let q = supabase.from("credit_ledger").select("reason, delta, created_at").lt("delta", 0);
    if (win.hours !== null) {
      const since = new Date(Date.now() - win.hours * 3600 * 1000).toISOString();
      q = q.gte("created_at", since);
    }
    const { data: ledger } = await q.limit(10000);

    const c: Record<string, number> = {};
    (ledger ?? []).forEach((row: any) => {
      const key = reasonToServiceKey(row.reason ?? "");
      if (!key) return;
      c[key] = (c[key] ?? 0) + 1;
    });
    setCounts(c);

    // 3. Revenue (lifetime — orders are typically few)
    const { data: orders } = await supabase.from("orders").select("total,status");
    const rev = (orders ?? [])
      .filter((o: any) => o.status !== "cancelled")
      .reduce((s: number, o: any) => s + Number(o.total ?? 0), 0);
    setRevenueCents(Math.round(rev * 100));

    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [windowKey]);

  const rows = useMemo(() => {
    const allKeys = new Set<string>([
      ...Object.keys(counts),
      ...Object.keys(serviceCosts),
    ]);
    return Array.from(allKeys)
      .map((key) => {
        const calls = counts[key] ?? 0;
        const perCallCents = Number(serviceCosts[key] ?? 0);
        return {
          key,
          label: SERVICE_LABELS[key] ?? key,
          calls,
          perCallCents,
          totalCents: calls * perCallCents,
        };
      })
      .sort((a, b) => b.totalCents - a.totalCents || b.calls - a.calls);
  }, [counts, serviceCosts]);

  const totalSpendCents = rows.reduce((s, r) => s + r.totalCents, 0);
  const totalCalls = rows.reduce((s, r) => s + r.calls, 0);

  const startEditCosts = () => setEditingCosts({ ...serviceCosts });
  const saveCosts = async () => {
    if (!editingCosts) return;
    setSavingCosts(true);
    const { error } = await supabase
      .from("app_config")
      .update({ value: editingCosts as any, updated_at: new Date().toISOString() })
      .eq("key", "service_costs_eur_cents");
    setSavingCosts(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Service costs saved");
    setEditingCosts(null);
    load();
  };

  return (
    <div className="space-y-6">
      {/* Top KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Service spend</p>
          <p className="text-3xl font-display font-bold mt-1">{fmtEUR(totalSpendCents)}</p>
          <p className="text-xs text-muted-foreground mt-1">in selected window</p>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Service calls</p>
          <p className="text-3xl font-display font-bold mt-1">{totalCalls.toLocaleString()}</p>
          <p className="text-xs text-muted-foreground mt-1">billable provider calls</p>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Revenue (all time)</p>
          <p className="text-3xl font-display font-bold mt-1 text-gradient-ember">{fmtEUR(revenueCents)}</p>
          <p className="text-xs text-muted-foreground mt-1">orders excluding cancelled</p>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Net (all time − window spend)</p>
          <p className={`text-3xl font-display font-bold mt-1 ${revenueCents - totalSpendCents >= 0 ? "text-primary" : "text-destructive"}`}>
            {fmtEUR(revenueCents - totalSpendCents)}
          </p>
          <p className="text-xs text-muted-foreground mt-1">rough estimate</p>
        </div>
      </div>

      {/* Window picker */}
      <div className="flex flex-wrap gap-2">
        {WINDOWS.map((w) => (
          <Button
            key={w.key}
            size="sm"
            variant={windowKey === w.key ? "jinn" : "outline"}
            onClick={() => setWindowKey(w.key)}
          >
            {w.label}
          </Button>
        ))}
      </div>

      {/* Spend by service */}
      <div className="glass-card rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-lg flex items-center gap-2">
            <TrendingDown className="w-5 h-5" /> Spend by service
          </h3>
          {!editingCosts ? (
            <Button size="sm" variant="outline" onClick={startEditCosts}>Edit per-call costs</Button>
          ) : (
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setEditingCosts(null)}>Cancel</Button>
              <Button size="sm" variant="jinn" onClick={saveCosts} disabled={savingCosts}>
                <Save className="w-4 h-4 mr-1" /> Save
              </Button>
            </div>
          )}
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No service usage in this window yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground border-b border-border/40">
                  <th className="py-2 pr-4">Service</th>
                  <th className="py-2 pr-4 text-right">Calls</th>
                  <th className="py-2 pr-4 text-right">Cost / call</th>
                  <th className="py-2 pr-4 text-right">Total spend</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className="border-b border-border/20">
                    <td className="py-3 pr-4 font-medium">{r.label}<div className="text-xs text-muted-foreground font-normal">{r.key}</div></td>
                    <td className="py-3 pr-4 text-right tabular-nums">{r.calls.toLocaleString()}</td>
                    <td className="py-3 pr-4 text-right tabular-nums">
                      {editingCosts ? (
                        <div className="flex items-center justify-end gap-1">
                          <span className="text-muted-foreground">€</span>
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            value={(Number(editingCosts[r.key] ?? 0) / 100).toString()}
                            onChange={(e) => {
                              const v = Math.round(parseFloat(e.target.value || "0") * 100);
                              setEditingCosts({ ...editingCosts, [r.key]: isNaN(v) ? 0 : v });
                            }}
                            className="h-8 w-24 text-right"
                          />
                        </div>
                      ) : (
                        fmtEUR(r.perCallCents)
                      )}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums font-semibold">{fmtEUR(r.totalCents)}</td>
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td className="py-3 pr-4">Total</td>
                  <td className="py-3 pr-4 text-right tabular-nums">{totalCalls.toLocaleString()}</td>
                  <td className="py-3 pr-4 text-right text-muted-foreground">—</td>
                  <td className="py-3 pr-4 text-right tabular-nums text-gradient-ember">{fmtEUR(totalSpendCents)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        <p className="text-xs text-muted-foreground mt-4 flex items-start gap-2">
          <Activity className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          Spend is calculated as <code className="text-[11px]">calls × cost-per-call</code>. Edit the per-call costs to match what you actually pay each provider. More finance features (revenue trends, margin per user, payouts) coming soon.
        </p>
      </div>
    </div>
  );
};

export default AdminFinances;
