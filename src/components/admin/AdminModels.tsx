import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Loader2, Upload, Trash2, Link2, RefreshCw, Search, PackagePlus, Save } from "lucide-react";
import ProductPreview3D from "./ProductPreview3D";
import { callPrintful } from "./printful/AdminPrintful";
import { grossProfit, marginPct, priceForMargin } from "@/lib/pricing";

type Variant = { id: number; name: string; size: string; color: string; color_code?: string; cost: number | null };
type Model = {
  id: string; slug: string; name: string; description: string | null; file_url: string; storage_path: string | null;
  settings: any; printful_product_id: number | null; printful_data: any; printful_synced_at: string | null;
};

const storeId = () => localStorage.getItem("pf_store") || undefined;

const AdminModels = () => {
  const [models, setModels] = useState<Model[]>([]);
  const [loading, setLoading] = useState(true);
  const [sel, setSel] = useState<Model | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [buildOpen, setBuildOpen] = useState(false);

  const load = async () => {
    const { data } = await supabase.from("model_assets").select("*").order("created_at");
    const rows = (data ?? []) as Model[];
    setModels(rows);
    setSel((s) => (s ? rows.find((r) => r.id === s.id) ?? rows[0] ?? null : rows[0] ?? null));
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const upload = async (file: File) => {
    if (!/\.(glb|gltf)$/i.test(file.name)) { toast.error("Please choose a .glb or .gltf file"); return; }
    setUploading(true);
    try {
      const slug = file.name.replace(/\.(glb|gltf)$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now().toString(36);
      const path = `${slug}/${file.name}`;
      const up = await supabase.storage.from("models").upload(path, file, { contentType: "model/gltf-binary" });
      if (up.error) throw up.error;
      const signed = await supabase.storage.from("models").createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
      if (signed.error) throw signed.error;
      const { error } = await supabase.from("model_assets").insert({
        slug, name: file.name.replace(/\.(glb|gltf)$/i, ""), file_url: signed.data.signedUrl, storage_path: path,
        settings: { scale: 1, yOffset: 0 },
      });
      if (error) throw error;
      toast.success("Model uploaded");
      await load();
    } catch (e: any) { toast.error(e.message ?? "Upload failed"); }
    setUploading(false);
  };

  const saveDetails = async () => {
    if (!sel) return;
    const { error } = await supabase.from("model_assets").update({
      name: sel.name, description: sel.description, settings: sel.settings, updated_at: new Date().toISOString(),
    }).eq("id", sel.id);
    if (error) toast.error(error.message); else { toast.success("Saved"); load(); }
  };

  const remove = async () => {
    if (!sel || !confirm(`Delete "${sel.name}"?`)) return;
    if (sel.storage_path) await supabase.storage.from("models").remove([sel.storage_path]);
    const { error } = await supabase.from("model_assets").delete().eq("id", sel.id);
    if (error) toast.error(error.message); else { setSel(null); load(); }
  };

  const sync = async (printfulId: number) => {
    if (!sel) return;
    setBusy(true);
    try {
      await callPrintful("sync_model", { storeId: storeId(), params: { id: printfulId, modelId: sel.id } });
      toast.success("Printful details updated");
      setAssignOpen(false);
      await load();
    } catch (e: any) { toast.error(e.message ?? "Sync failed"); }
    setBusy(false);
  };

  if (loading) return <div className="glass-card rounded-2xl p-8 flex justify-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;

  const pd = sel?.printful_data;
  const variants: Variant[] = pd?.variants ?? [];
  const costs = variants.map((v) => v.cost).filter((c): c is number => c != null);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{models.length} models</p>
        <label>
          <input type="file" accept=".glb,.gltf" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          <Button asChild variant="jinn" size="sm" disabled={uploading}>
            <span>{uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 mr-1" />} Upload model</span>
          </Button>
        </label>
      </div>

      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {models.map((m) => (
          <button key={m.id} onClick={() => setSel(m)}
            className={`shrink-0 rounded-xl border px-3 py-2 text-sm text-left ${sel?.id === m.id ? "border-primary bg-primary/10" : "border-border/40"}`}>
            <div className="font-medium">{m.name}</div>
            <div className="text-[0.7rem] text-muted-foreground">{m.printful_data?.product?.name ?? "No Printful product"}</div>
          </button>
        ))}
      </div>

      {sel && (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-4">
          <div className="glass-card rounded-2xl p-4 space-y-3">
            <div className="aspect-square rounded-xl bg-secondary/60 overflow-hidden">
              <ProductPreview3D key={sel.file_url} slug={sel.slug} name={sel.name} color="#ffffff"
                model={{ url: sel.file_url, scale: Number(sel.settings?.scale ?? 1), yOffset: Number(sel.settings?.yOffset ?? 0) }} />
            </div>
            <div><Label>Name</Label><Input value={sel.name} onChange={(e) => setSel({ ...sel, name: e.target.value })} /></div>
            <div><Label>Description</Label><Textarea value={sel.description ?? ""} onChange={(e) => setSel({ ...sel, description: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Scale</Label><Input type="number" step="0.1" value={sel.settings?.scale ?? 1} onChange={(e) => setSel({ ...sel, settings: { ...sel.settings, scale: parseFloat(e.target.value) || 0 } })} /></div>
              <div><Label>Vertical offset</Label><Input type="number" step="0.1" value={sel.settings?.yOffset ?? 0} onChange={(e) => setSel({ ...sel, settings: { ...sel.settings, yOffset: parseFloat(e.target.value) || 0 } })} /></div>
            </div>
            <div className="flex gap-2">
              <Button variant="jinn" size="sm" onClick={saveDetails}><Save className="w-4 h-4 mr-1" /> Save</Button>
              <Button variant="outline" size="sm" onClick={remove}><Trash2 className="w-4 h-4 text-destructive" /></Button>
            </div>
          </div>

          <div className="glass-card rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-bold">Printful product</h3>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setAssignOpen(true)}><Link2 className="w-4 h-4 mr-1" /> {pd ? "Change" : "Assign"}</Button>
                {sel.printful_product_id && <Button size="sm" variant="outline" disabled={busy} onClick={() => sync(sel.printful_product_id!)}>
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}</Button>}
              </div>
            </div>
            {!pd ? (
              <p className="text-sm text-muted-foreground">Not linked yet. Assign the Printful product this model represents to pull in its colors, sizes, print areas and costs.</p>
            ) : (
              <>
                <div className="flex gap-3">
                  {pd.product.image && <img src={pd.product.image} alt="" className="w-20 h-20 rounded-lg object-cover bg-secondary" />}
                  <div className="min-w-0">
                    <div className="font-medium">{pd.product.name}</div>
                    <div className="text-xs text-muted-foreground">#{pd.product.id} · {pd.product.brand} {pd.product.model}</div>
                    <div className="text-xs text-muted-foreground">Updated {sel.printful_synced_at ? new Date(sel.printful_synced_at).toLocaleString() : "—"}</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-secondary/50 p-2"><div className="text-lg font-bold">{variants.length}</div><div className="text-[0.7rem] text-muted-foreground">variants</div></div>
                  <div className="rounded-xl bg-secondary/50 p-2"><div className="text-lg font-bold">{new Set(variants.map((v) => v.color)).size}</div><div className="text-[0.7rem] text-muted-foreground">colors</div></div>
                  <div className="rounded-xl bg-secondary/50 p-2"><div className="text-lg font-bold">{costs.length ? `${Math.min(...costs).toFixed(2)}` : "—"}</div><div className="text-[0.7rem] text-muted-foreground">from {pd.currency}</div></div>
                </div>
                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1">Print areas</div>
                  <div className="flex flex-wrap gap-1">{(pd.product.placements ?? []).map((p: any) => (
                    <span key={p.placement + p.technique} className="text-xs rounded-full bg-secondary/60 px-2 py-0.5">{p.placement} · {p.technique}</span>))}</div>
                </div>
                <p className="text-xs text-muted-foreground">The 3D model is only our preview. Fulfillment still needs a print file for each print area.</p>
                <Button variant="jinn" size="sm" onClick={() => setBuildOpen(true)}><PackagePlus className="w-4 h-4 mr-1" /> Create store product</Button>
              </>
            )}
          </div>
        </div>
      )}

      <AssignDialog open={assignOpen} onOpenChange={setAssignOpen} onPick={sync} busy={busy} />
      {sel && pd && <BuildDialog open={buildOpen} onOpenChange={setBuildOpen} model={sel} />}
    </div>
  );
};

const AssignDialog = ({ open, onOpenChange, onPick, busy }: { open: boolean; onOpenChange: (o: boolean) => void; onPick: (id: number) => void; busy: boolean }) => {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState("");
  useEffect(() => {
    if (!open || items.length) return;
    setLoading(true);
    (async () => {
      const all: any[] = [];
      for (let offset = 0; offset < 600; offset += 100) {
        const r = await callPrintful("catalog", { storeId: storeId(), params: { limit: 100, offset } }).catch(() => null);
        const d = r?.data ?? [];
        all.push(...d);
        if (d.length < 100) break;
      }
      setItems(all); setLoading(false);
    })();
  }, [open, items.length]);
  const list = items.filter((p) => !q || `${p.name} ${p.type} ${p.brand ?? ""}`.toLowerCase().includes(q.toLowerCase())).slice(0, 60);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto w-[calc(100vw-1.5rem)]">
        <DialogHeader><DialogTitle>Assign Printful product</DialogTitle></DialogHeader>
        <div className="relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" autoFocus placeholder="Search e.g. hoodie, Gildan, bottle" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {loading ? <div className="py-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin" /></div> : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {list.map((p) => (
              <button key={p.id} disabled={busy} onClick={() => onPick(p.id)} className="text-left rounded-xl border border-border/40 hover:border-primary p-2 transition">
                <div className="aspect-square rounded-lg bg-secondary overflow-hidden mb-2">{p.image && <img src={p.image} alt="" loading="lazy" className="w-full h-full object-cover" />}</div>
                <div className="text-sm font-medium line-clamp-2">{p.name}</div>
                <div className="text-xs text-muted-foreground">#{p.id}</div>
              </button>
            ))}
          </div>
        )}
        {busy && <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Fetching product details from Printful…</p>}
      </DialogContent>
    </Dialog>
  );
};

const BuildDialog = ({ open, onOpenChange, model }: { open: boolean; onOpenChange: (o: boolean) => void; model: Model }) => {
  const pd = model.printful_data;
  const variants: Variant[] = pd.variants;
  const colors = useMemo(() => Array.from(new Map(variants.map((v) => [v.color, v.color_code])).entries()), [variants]);
  const sizes = useMemo(() => Array.from(new Set(variants.map((v) => v.size))), [variants]);
  const [pickColors, setPickColors] = useState<string[]>([]);
  const [pickSizes, setPickSizes] = useState<string[]>([]);
  const [name, setName] = useState(model.name);
  const [price, setPrice] = useState(0);
  const [saving, setSaving] = useState(false);

  const chosen = variants.filter((v) => pickColors.includes(v.color) && pickSizes.includes(v.size));
  const maxCost = Math.max(0, ...chosen.map((v) => v.cost ?? 0));
  const toggle = (arr: string[], set: (a: string[]) => void, v: string) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const create = async () => {
    if (!chosen.length) { toast.error("Pick at least one color and size"); return; }
    if (price <= maxCost) { toast.error("Retail price must be above the Printful cost"); return; }
    setSaving(true);
    const slug = `${model.slug}-${Date.now().toString(36)}`;
    const { data: prod, error } = await supabase.from("products").insert({
      slug, name, price, description: pd.product.description?.slice(0, 2000) ?? "", sizes: pickSizes, colors: pickColors,
      image_url: pd.product.image ?? "", stock_status: "instock", is_visible: false,
    }).select("id").single();
    if (error || !prod) { toast.error(error?.message ?? "Failed"); setSaving(false); return; }
    const { error: mErr } = await supabase.from("product_printful_map").insert({
      product_id: prod.id, model_id: model.id, printful_product_id: pd.product.id, currency: pd.currency,
      variants: chosen.map((v) => ({ size: v.size, color: v.color, catalog_variant_id: v.id, cost: v.cost })),
    });
    setSaving(false);
    if (mErr) { toast.error(mErr.message); return; }
    toast.success("Product created as hidden — publish it from Products");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto w-[calc(100vw-1.5rem)]">
        <DialogHeader><DialogTitle>Create store product</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div><Label>Product name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div>
            <Label>Colors</Label>
            <div className="flex flex-wrap gap-1.5 mt-1 max-h-40 overflow-y-auto">
              {colors.map(([c, code]) => (
                <button key={c} onClick={() => toggle(pickColors, setPickColors, c)}
                  className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${pickColors.includes(c) ? "border-primary bg-primary/10" : "border-border/40"}`}>
                  <span className="w-3 h-3 rounded-full border border-border" style={{ background: code ?? undefined }} />{c}
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label>Sizes</Label>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {sizes.map((s) => (
                <button key={s} onClick={() => toggle(pickSizes, setPickSizes, s)}
                  className={`rounded-full border px-3 py-1 text-xs ${pickSizes.includes(s) ? "border-primary bg-primary/10" : "border-border/40"}`}>{s}</button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="rounded-xl bg-secondary/50 p-2"><div className="font-bold">{chosen.length}</div><div className="text-[0.7rem] text-muted-foreground">variants</div></div>
            <div className="rounded-xl bg-secondary/50 p-2"><div className="font-bold">{maxCost.toFixed(2)}</div><div className="text-[0.7rem] text-muted-foreground">max cost {pd.currency}</div></div>
            <div className="rounded-xl bg-secondary/50 p-2"><div className="font-bold">{grossProfit(price, maxCost).toFixed(2)}</div><div className="text-[0.7rem] text-muted-foreground">min profit</div></div>
            <div className="rounded-xl bg-secondary/50 p-2"><div className="font-bold">{marginPct(price, maxCost)}%</div><div className="text-[0.7rem] text-muted-foreground">margin</div></div>
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1"><Label>Retail price ({pd.currency})</Label><Input type="number" step="0.01" value={price} onChange={(e) => setPrice(parseFloat(e.target.value) || 0)} /></div>
            <Button variant="outline" size="sm" disabled={!maxCost} onClick={() => setPrice(priceForMargin(maxCost, 50))}>50% margin</Button>
          </div>
          <p className="text-xs text-muted-foreground">Costs are Printful's base price for the first print area. Shipping, tax and extra print areas are not included.</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="jinn" onClick={create} disabled={saving}>{saving && <Loader2 className="w-4 h-4 animate-spin mr-1" />} Create</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default AdminModels;
