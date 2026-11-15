import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, CheckCircle2, AlertTriangle, PlugZap, RefreshCw, Search, Store } from "lucide-react";

type Status = { connected: boolean; reason?: string; message?: string; scopes?: string[]; stores?: any[] };

const REASONS: Record<string, string> = {
  missing_token: "No Printful token is saved yet.",
  invalid_token: "Printful rejected the token. It may be wrong, expired or revoked.",
  missing_scope: "The token is missing a required permission.",
  api_error: "Printful could not be reached right now. Try again shortly.",
};

export const callPrintful = async (action: string, extra: Record<string, unknown> = {}) => {
  const { data, error } = await supabase.functions.invoke("printful", { body: { action, ...extra } });
  if (error) throw error;
  return data;
};

const AdminPrintful = () => {
  const [status, setStatus] = useState<Status | null>(null);
  const [loading, setLoading] = useState(true);
  const [storeId, setStoreId] = useState<string>(() => localStorage.getItem("pf_store") ?? "");
  const [catalog, setCatalog] = useState<any[]>([]);
  const [catLoading, setCatLoading] = useState(false);
  const [q, setQ] = useState("");

  const load = async () => {
    setLoading(true);
    try { setStatus(await callPrintful("status")); }
    catch (e: any) { setStatus({ connected: false, reason: "api_error", message: e.message }); }
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const loadCatalog = async () => {
    setCatLoading(true);
    try {
      const r = await callPrintful("catalog", { storeId: storeId || undefined, params: { limit: 100 } });
      setCatalog(r.data ?? []);
    } finally { setCatLoading(false); }
  };

  const pickStore = (id: string) => { setStoreId(id); localStorage.setItem("pf_store", id); };

  if (loading) return <div className="glass-card rounded-2xl p-8 flex justify-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;

  const filtered = catalog.filter((p) => !q || `${p.name} ${p.type}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="space-y-4">
      <div className="glass-card rounded-2xl p-5 sm:p-6">
        <div className="flex items-start gap-3">
          {status?.connected ? <CheckCircle2 className="w-6 h-6 text-primary shrink-0" /> : <AlertTriangle className="w-6 h-6 text-accent shrink-0" />}
          <div className="flex-1 min-w-0">
            <h3 className="font-display text-lg font-bold">{status?.connected ? "Printful connected" : "Printful not connected"}</h3>
            <p className="text-sm text-muted-foreground">
              {status?.connected ? `${status.stores?.length ?? 0} store(s) available · ${status.scopes?.length ?? 0} permissions` : REASONS[status?.reason ?? "api_error"]}
            </p>
            {status?.message && !status.connected && <p className="text-xs text-muted-foreground mt-1">{status.message}</p>}
          </div>
          <Button size="sm" variant="outline" onClick={load}><RefreshCw className="w-4 h-4" /></Button>
        </div>
        {!status?.connected && (
          <ol className="mt-4 text-sm text-muted-foreground list-decimal list-inside space-y-1">
            <li>In Printful, open Settings → API (developers.printful.com) and create a private token.</li>
            <li>Give it access to catalog, orders, stores, files, webhooks and sync products.</li>
            <li>Paste it into the secure token form your assistant provides — it's stored only on the server.</li>
            <li>Press refresh above.</li>
          </ol>
        )}
      </div>

      {status?.connected && (
        <>
          <div className="glass-card rounded-2xl p-5">
            <h3 className="font-display font-bold mb-3 flex items-center gap-2"><Store className="w-4 h-4" /> Stores</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {(status.stores ?? []).map((s: any) => (
                <button key={s.id} onClick={() => pickStore(String(s.id))}
                  className={`text-left rounded-xl border p-3 transition ${storeId === String(s.id) ? "border-primary bg-primary/10" : "border-border/40 hover:border-primary/50"}`}>
                  <div className="font-medium">{s.name}</div>
                  <div className="text-xs text-muted-foreground">#{s.id} · {s.type ?? "store"}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="glass-card rounded-2xl p-5">
            <div className="flex flex-wrap gap-2 items-center justify-between mb-3">
              <h3 className="font-display font-bold">Catalog</h3>
              <Button size="sm" variant="jinn" onClick={loadCatalog} disabled={catLoading}>
                {catLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlugZap className="w-4 h-4 mr-1" />} Load catalog
              </Button>
            </div>
            {catalog.length > 0 && (
              <div className="relative mb-3">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input className="pl-9" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {filtered.map((p) => (
                <div key={p.id} className="rounded-xl border border-border/40 p-2">
                  <div className="aspect-square rounded-lg bg-secondary overflow-hidden mb-2">
                    {p.image && <img src={p.image} alt={p.name} loading="lazy" className="w-full h-full object-cover" />}
                  </div>
                  <div className="text-sm font-medium line-clamp-2">{p.name}</div>
                  <div className="text-xs text-muted-foreground">#{p.id} · {p.variant_count ?? "?"} variants</div>
                </div>
              ))}
            </div>
            {catalog.length === 0 && !catLoading && <p className="text-sm text-muted-foreground">Load the live Printful catalog to browse products.</p>}
          </div>
        </>
      )}
    </div>
  );
};

export default AdminPrintful;
