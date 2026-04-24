import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Search, Trash2, Download, ImageOff, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";

interface Gen {
  id: string;
  created_at: string;
  user_id: string | null;
  user_email: string | null;
  guest_hash: string | null;
  model: string;
  style: string | null;
  prompt: string | null;
  image_url: string | null;
  storage_path: string | null;
  credits_cost: number;
  success: boolean;
  error: string | null;
}

const AdminGenerations = () => {
  const [items, setItems] = useState<Gen[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [hideFailed, setHideFailed] = useState(true);
  const [zoom, setZoom] = useState<Gen | null>(null);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.rpc("admin_list_generations", { _limit: 200, _offset: 0 });
    if (error) toast.error(error.message);
    setItems((data ?? []) as any);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const remove = async (g: Gen) => {
    if (!confirm("Delete this generation?")) return;
    if (g.storage_path) {
      await supabase.storage.from("generations").remove([g.storage_path]);
    }
    const { error } = await supabase.from("generations").delete().eq("id", g.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Deleted");
    setItems(items.filter(i => i.id !== g.id));
    if (zoom?.id === g.id) setZoom(null);
  };

  const download = async (g: Gen) => {
    if (!g.image_url) return;
    try {
      const res = await fetch(g.image_url);
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `jinn-${g.id}.png`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      toast.error("Download failed");
    }
  };

  const filtered = items.filter(g => {
    if (hideFailed && !g.success) return false;
    if (!q) return true;
    const ql = q.toLowerCase();
    return (
      g.prompt?.toLowerCase().includes(ql) ||
      g.user_email?.toLowerCase().includes(ql) ||
      g.style?.toLowerCase().includes(ql) ||
      g.model?.toLowerCase().includes(ql)
    );
  });

  const stats = {
    total: items.length,
    success: items.filter(i => i.success).length,
    fromUsers: items.filter(i => i.user_id).length,
    fromGuests: items.filter(i => !i.user_id).length,
  };

  if (loading) {
    return <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-4">
      {/* Stats strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        <div className="glass-card rounded-xl p-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Total</div>
          <div className="font-display text-xl">{stats.total}</div>
        </div>
        <div className="glass-card rounded-xl p-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Successful</div>
          <div className="font-display text-xl text-emerald-400">{stats.success}</div>
        </div>
        <div className="glass-card rounded-xl p-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">From users</div>
          <div className="font-display text-xl">{stats.fromUsers}</div>
        </div>
        <div className="glass-card rounded-xl p-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">From guests</div>
          <div className="font-display text-xl text-muted-foreground">{stats.fromGuests}</div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 sm:max-w-sm min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search prompt, email, style…" className="pl-10" />
        </div>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={hideFailed} onChange={e => setHideFailed(e.target.checked)} />
          Hide failed
        </label>
        <Button variant="outline" size="sm" onClick={load}>Refresh</Button>
        <span className="text-xs text-muted-foreground ml-auto">{filtered.length} shown</span>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center text-muted-foreground text-sm">
          No generations yet.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
          {filtered.map(g => (
            <div key={g.id} className="glass-card rounded-2xl overflow-hidden group">
              <button
                className="aspect-square bg-checkered relative w-full block"
                style={{
                  backgroundImage: "linear-gradient(45deg, hsl(var(--muted)) 25%, transparent 25%), linear-gradient(-45deg, hsl(var(--muted)) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, hsl(var(--muted)) 75%), linear-gradient(-45deg, transparent 75%, hsl(var(--muted)) 75%)",
                  backgroundSize: "16px 16px",
                  backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
                }}
                onClick={() => setZoom(g)}
              >
                {g.image_url ? (
                  <img
                    src={g.image_url}
                    alt={g.prompt ?? "Generation"}
                    loading="lazy"
                    className="absolute inset-0 w-full h-full object-contain transition-transform group-hover:scale-105"
                  />
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground gap-1">
                    <ImageOff className="w-8 h-8" />
                    <span className="text-[10px]">No image</span>
                  </div>
                )}
                {!g.success && (
                  <span className="absolute top-2 left-2 text-[10px] uppercase bg-destructive/80 text-destructive-foreground px-2 py-0.5 rounded-full">failed</span>
                )}
                {g.style && (
                  <span className="absolute top-2 right-2 text-[10px] uppercase bg-card/80 backdrop-blur px-2 py-0.5 rounded-full">{g.style}</span>
                )}
              </button>
              <div className="p-3 space-y-1.5">
                <p className="text-xs line-clamp-2 min-h-[2.25rem]" title={g.prompt ?? ""}>{g.prompt || <span className="text-muted-foreground">No prompt</span>}</p>
                <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                  <span className="truncate" title={g.user_email ?? "guest"}>{g.user_email ?? "👤 guest"}</span>
                  <span>{new Date(g.created_at).toLocaleDateString()}</span>
                </div>
                <div className="flex items-center justify-between gap-1 pt-1 border-t border-border/30">
                  <span className="text-[10px] text-muted-foreground truncate">{g.model}</span>
                  <div className="flex gap-0.5">
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => download(g)} title="Download" disabled={!g.image_url}>
                      <Download className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => remove(g)} title="Delete">
                      <Trash2 className="w-3.5 h-3.5 text-destructive" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Zoom dialog */}
      <Dialog open={!!zoom} onOpenChange={(o) => !o && setZoom(null)}>
        <DialogContent className="max-w-4xl w-[calc(100vw-1.5rem)] max-h-[90vh] overflow-y-auto p-0">
          {zoom && (
            <div className="grid md:grid-cols-[2fr_1fr] gap-0">
              <div
                className="relative aspect-square md:aspect-auto md:min-h-[500px]"
                style={{
                  backgroundImage: "linear-gradient(45deg, hsl(var(--muted)) 25%, transparent 25%), linear-gradient(-45deg, hsl(var(--muted)) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, hsl(var(--muted)) 75%), linear-gradient(-45deg, transparent 75%, hsl(var(--muted)) 75%)",
                  backgroundSize: "20px 20px",
                  backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0px",
                }}
              >
                {zoom.image_url ? (
                  <img src={zoom.image_url} alt={zoom.prompt ?? ""} className="absolute inset-0 w-full h-full object-contain" />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-muted-foreground"><ImageOff className="w-12 h-12" /></div>
                )}
              </div>
              <div className="p-5 space-y-3 text-sm">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Prompt</div>
                  <p className="mt-0.5">{zoom.prompt || "—"}</p>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-[10px] uppercase text-muted-foreground">Style</div>
                    <div>{zoom.style || "—"}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-muted-foreground">Model</div>
                    <div>{zoom.model}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-muted-foreground">Cost</div>
                    <div>{zoom.credits_cost} credits</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-muted-foreground">Date</div>
                    <div>{new Date(zoom.created_at).toLocaleString()}</div>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-muted-foreground">Created by</div>
                  <div className="text-xs break-all">{zoom.user_email || (zoom.guest_hash ? `guest · ${zoom.guest_hash.slice(0, 12)}…` : "unknown")}</div>
                </div>
                {zoom.error && (
                  <div>
                    <div className="text-[10px] uppercase text-destructive">Error</div>
                    <p className="text-xs text-destructive/80 break-all">{zoom.error}</p>
                  </div>
                )}
                <div className="flex gap-2 pt-2">
                  <Button variant="jinn" size="sm" onClick={() => download(zoom)} disabled={!zoom.image_url}>
                    <Download className="w-4 h-4 mr-1" /> Download
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => remove(zoom)}>
                    <Trash2 className="w-4 h-4 mr-1" /> Delete
                  </Button>
                  <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setZoom(null)}>
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminGenerations;
