import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Search, Trash2, Download, ImageOff, Loader2, X, Eye } from "lucide-react";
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
  original_image_url: string | null;
  original_storage_path: string | null;
  reference_image_urls: string[] | null;
  credits_cost: number;
  success: boolean;
  error: string | null;
  duration_ms: number | null;
  reference_count: number;
}

const formatDuration = (ms: number | null | undefined): string => {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
};

const AdminGenerations = () => {
  const [items, setItems] = useState<Gen[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [hideFailed, setHideFailed] = useState(true);
  const [zoom, setZoom] = useState<Gen | null>(null);
  const [showOriginalInZoom, setShowOriginalInZoom] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.rpc("admin_list_generations", { _limit: 200, _offset: 0 });
    if (error) toast.error(error.message);
    setItems((data ?? []) as any);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  // Reset original toggle whenever the zoomed item changes
  useEffect(() => { setShowOriginalInZoom(false); }, [zoom?.id]);

  const remove = async (g: Gen) => {
    if (!confirm("Delete this generation?")) return;
    const paths = [g.storage_path, g.original_storage_path].filter(Boolean) as string[];
    if (paths.length > 0) {
      await supabase.storage.from("generations").remove(paths);
    }
    const { error } = await supabase.from("generations").delete().eq("id", g.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Deleted");
    setItems(items.filter(i => i.id !== g.id));
    if (zoom?.id === g.id) setZoom(null);
  };

  const download = async (g: Gen, original = false) => {
    const url = original ? g.original_image_url : g.image_url;
    if (!url) return;
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `jinn-${g.id}${original ? "-original" : ""}.png`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      toast.error("Download failed");
    }
  };

  const downloadUrl = async (url: string, name: string) => {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const ext = (url.split("?")[0].split(".").pop() || "png").slice(0, 4);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${name}.${ext}`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      toast.error("Download failed");
    }
  };

  const downloadRefs = async (g: Gen) => {
    const urls = g.reference_image_urls ?? [];
    for (let i = 0; i < urls.length; i++) {
      await downloadUrl(urls[i], `jinn-${g.id}-ref-${i + 1}`);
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

  const stats = useMemo(() => {
    const successful = items.filter(i => i.success);
    const withDuration = successful.filter(i => typeof i.duration_ms === "number");
    const durations = withDuration.map(i => i.duration_ms!) as number[];
    const avg = durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null;
    const min = durations.length ? Math.min(...durations) : null;
    const max = durations.length ? Math.max(...durations) : null;

    // Per-model breakdown
    const byModel = new Map<string, { count: number; totalMs: number; samples: number; cost: number }>();
    for (const g of successful) {
      const cur = byModel.get(g.model) ?? { count: 0, totalMs: 0, samples: 0, cost: 0 };
      cur.count += 1;
      cur.cost += g.credits_cost;
      if (typeof g.duration_ms === "number") {
        cur.totalMs += g.duration_ms;
        cur.samples += 1;
      }
      byModel.set(g.model, cur);
    }
    const modelRows = Array.from(byModel.entries())
      .map(([model, v]) => ({
        model,
        count: v.count,
        avgMs: v.samples ? v.totalMs / v.samples : null,
        avgCost: v.count ? v.cost / v.count : 0,
      }))
      .sort((a, b) => b.count - a.count);

    return {
      total: items.length,
      success: successful.length,
      fromUsers: items.filter(i => i.user_id).length,
      fromGuests: items.filter(i => !i.user_id).length,
      avgMs: avg,
      minMs: min,
      maxMs: max,
      modelRows,
    };
  }, [items]);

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

      {/* Time stats strip */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="glass-card rounded-xl p-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Avg time</div>
          <div className="font-display text-xl text-accent">{formatDuration(stats.avgMs)}</div>
        </div>
        <div className="glass-card rounded-xl p-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Fastest</div>
          <div className="font-display text-xl">{formatDuration(stats.minMs)}</div>
        </div>
        <div className="glass-card rounded-xl p-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Slowest</div>
          <div className="font-display text-xl">{formatDuration(stats.maxMs)}</div>
        </div>
      </div>

      {/* Per-model breakdown */}
      {stats.modelRows.length > 0 && (
        <div className="glass-card rounded-xl overflow-hidden">
          <div className="px-3 py-2 text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border/30">
            By model
          </div>
          <div className="divide-y divide-border/30">
            {stats.modelRows.map(row => (
              <div key={row.model} className="grid grid-cols-4 gap-2 px-3 py-2 text-xs items-center">
                <div className="font-mono truncate" title={row.model}>{row.model}</div>
                <div className="text-muted-foreground"><span className="text-foreground">{row.count}</span> runs</div>
                <div className="text-muted-foreground">avg <span className="text-accent">{formatDuration(row.avgMs)}</span></div>
                <div className="text-muted-foreground">avg <span className="text-foreground">{row.avgCost.toFixed(1)}</span> cr</div>
              </div>
            ))}
          </div>
        </div>
      )}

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
                {g.duration_ms != null && (
                  <span className="absolute bottom-2 right-2 text-[10px] bg-card/80 backdrop-blur px-2 py-0.5 rounded-full font-mono">
                    {formatDuration(g.duration_ms)}
                  </span>
                )}
              </button>
              <div className="p-3 space-y-1.5">
                <p className="text-xs line-clamp-2 min-h-[2.25rem]" title={g.prompt ?? ""}>{g.prompt || <span className="text-muted-foreground">No prompt</span>}</p>
                <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                  <span className="truncate" title={g.user_email ?? "guest"}>{g.user_email ?? "👤 guest"}</span>
                  <span>{new Date(g.created_at).toLocaleDateString()}</span>
                </div>
                <div className="flex items-center justify-between gap-1 pt-1 border-t border-border/30">
                  <span className="text-[10px] text-muted-foreground truncate">
                    {g.model}
                    {g.reference_count > 0 && <> · <span className="text-foreground/70">{g.reference_count} ref</span></>}
                  </span>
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
          {zoom && (() => {
            const hasOriginal = !!zoom.original_image_url;
            const displayed = showOriginalInZoom && hasOriginal ? zoom.original_image_url : zoom.image_url;
            return (
              <div className="grid md:grid-cols-[2fr_1fr] gap-0">
                <div
                  className="relative aspect-square md:aspect-auto md:min-h-[500px]"
                  style={{
                    backgroundImage: "linear-gradient(45deg, hsl(var(--muted)) 25%, transparent 25%), linear-gradient(-45deg, hsl(var(--muted)) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, hsl(var(--muted)) 75%), linear-gradient(-45deg, transparent 75%, hsl(var(--muted)) 75%)",
                    backgroundSize: "20px 20px",
                    backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0px",
                  }}
                >
                  {displayed ? (
                    <img src={displayed} alt={zoom.prompt ?? ""} className="absolute inset-0 w-full h-full object-contain" />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center text-muted-foreground"><ImageOff className="w-12 h-12" /></div>
                  )}
                  {hasOriginal && (
                    <button
                      onClick={() => setShowOriginalInZoom(v => !v)}
                      className={`absolute top-3 left-3 h-8 px-3 rounded-full backdrop-blur flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-display transition-all shadow-md ${
                        showOriginalInZoom
                          ? "bg-accent text-accent-foreground shadow-[0_0_12px_hsl(var(--accent)/0.6)]"
                          : "bg-background/80 text-foreground hover:bg-accent hover:text-accent-foreground"
                      }`}
                      title={showOriginalInZoom ? "Showing original" : "Show original (with background)"}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {showOriginalInZoom ? "Original" : "Cleaned"}
                    </button>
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
                      <div className="font-mono">{zoom.model}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-muted-foreground">Cost</div>
                      <div>{zoom.credits_cost} credits</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-muted-foreground">Duration</div>
                      <div className="text-accent">{formatDuration(zoom.duration_ms)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-muted-foreground">References</div>
                      <div>{zoom.reference_count}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-muted-foreground">Date</div>
                      <div>{new Date(zoom.created_at).toLocaleString()}</div>
                    </div>
                  </div>
                  {zoom.reference_image_urls && zoom.reference_image_urls.length > 0 && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Reference images</div>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 px-2 text-[10px]"
                          onClick={() => downloadRefs(zoom)}
                        >
                          <Download className="w-3 h-3 mr-1" /> All
                        </Button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {zoom.reference_image_urls.map((url, i) => (
                          <div key={i} className="relative group aspect-square rounded-md overflow-hidden bg-muted/30 border border-border/30 hover:border-accent transition-colors">
                            <a href={url} target="_blank" rel="noreferrer" className="block w-full h-full">
                              <img src={url} alt={`Reference ${i + 1}`} className="w-full h-full object-cover" loading="lazy" />
                            </a>
                            <button
                              onClick={(e) => { e.preventDefault(); downloadUrl(url, `jinn-${zoom.id}-ref-${i + 1}`); }}
                              title="Download reference"
                              className="absolute bottom-1 right-1 w-6 h-6 rounded-full bg-background/80 backdrop-blur flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                            >
                              <Download className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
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
                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button variant="jinn" size="sm" onClick={() => download(zoom)} disabled={!zoom.image_url}>
                      <Download className="w-4 h-4 mr-1" /> Cleaned
                    </Button>
                    {hasOriginal && (
                      <Button variant="outline" size="sm" onClick={() => download(zoom, true)}>
                        <Download className="w-4 h-4 mr-1" /> Original
                      </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={() => remove(zoom)}>
                      <Trash2 className="w-4 h-4 mr-1" /> Delete
                    </Button>
                    <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setZoom(null)}>
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminGenerations;
