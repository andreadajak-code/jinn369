import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, Search, X, Check, Sparkles, Image as ImageIcon, Crop } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { DEFAULT_REF_CROP, parseRefCrop, refCropStyle, type RefCrop } from "@/lib/refCrop";

interface Gen {
  id: string;
  created_at: string;
  user_email: string | null;
  model: string;
  style: string | null;
  prompt: string | null;
  image_url: string | null;
  original_image_url: string | null;
  reference_image_urls: string[] | null;
  reference_count: number;
  success: boolean;
}

interface ShowcaseRow {
  id: string;
  slot: number;
  generation_id: string;
  ref_crop: unknown;
}

const SLOT_LABELS = [
  "T-shirt 1", "T-shirt 2",
  "Hoodie 1", "Hoodie 2",
  "Cap 1", "Cap 2",
  "Bottle 1", "Bottle 2",
];

const AdminFrontend = () => {
  const [items, setItems] = useState<Gen[]>([]);
  const [showcase, setShowcase] = useState<ShowcaseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [pendingSlot, setPendingSlot] = useState<number | null>(null);
  const [savingSlot, setSavingSlot] = useState<number | null>(null);
  const [cropSlot, setCropSlot] = useState<number | null>(null);
  const [crop, setCrop] = useState<RefCrop>(DEFAULT_REF_CROP);

  const load = async () => {
    setLoading(true);
    const [genRes, showRes] = await Promise.all([
      supabase.rpc("admin_list_generations", { _limit: 500, _offset: 0 }),
      supabase.from("hero_showcase").select("id, slot, generation_id, ref_crop").order("slot"),
    ]);
    if (genRes.error) toast.error(genRes.error.message);
    if (showRes.error) toast.error(showRes.error.message);
    setItems(((genRes.data ?? []) as any[]).filter(g => g.success && g.image_url));
    setShowcase((showRes.data ?? []) as any);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const slotMap = useMemo(() => {
    const m = new Map<number, Gen | undefined>();
    for (const row of showcase) {
      m.set(row.slot, items.find(i => i.id === row.generation_id));
    }
    return m;
  }, [showcase, items]);

  const assignedGenIds = useMemo(
    () => new Set(showcase.map(r => r.generation_id)),
    [showcase]
  );

  const assignToSlot = async (slot: number, genId: string) => {
    setSavingSlot(slot);
    const { error } = await supabase
      .from("hero_showcase")
      .upsert({ slot, generation_id: genId, updated_at: new Date().toISOString() }, { onConflict: "slot" });
    setSavingSlot(null);
    if (error) { toast.error(error.message); return; }
    toast.success(`Assigned to ${SLOT_LABELS[slot]}`);
    setPendingSlot(null);
    load();
  };

  const refUrlFor = (gen: Gen | undefined) =>
    (gen?.reference_image_urls && gen.reference_image_urls[0]) || gen?.original_image_url || null;

  const openCrop = (slot: number) => {
    if (cropSlot === slot) { setCropSlot(null); return; }
    const row = showcase.find(r => r.slot === slot);
    setCrop(parseRefCrop(row?.ref_crop));
    setCropSlot(slot);
  };

  const saveCrop = async (slot: number) => {
    setSavingSlot(slot);
    const { error } = await supabase
      .from("hero_showcase")
      .update({ ref_crop: crop as any, updated_at: new Date().toISOString() })
      .eq("slot", slot);
    setSavingSlot(null);
    if (error) { toast.error(error.message); return; }
    toast.success("Crop saved");
    setCropSlot(null);
    load();
  };

  const clearSlot = async (slot: number) => {
    setSavingSlot(slot);
    const { error } = await supabase.from("hero_showcase").delete().eq("slot", slot);
    setSavingSlot(null);
    if (error) { toast.error(error.message); return; }
    toast.success("Cleared");
    load();
  };

  const filtered = items.filter(g => {
    if (!q) return true;
    const ql = q.toLowerCase();
    return (
      g.prompt?.toLowerCase().includes(ql) ||
      g.user_email?.toLowerCase().includes(ql) ||
      g.style?.toLowerCase().includes(ql) ||
      g.model?.toLowerCase().includes(ql)
    );
  });

  if (loading) {
    return <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl mb-1 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-primary" /> Hero Showcase
        </h2>
        <p className="text-xs text-muted-foreground">
          Pick 8 designs to feature in the homepage 3D carousel — 2 per product (T-shirt, Hoodie, Cap, Bottle).
        </p>
      </div>

      {/* 8 slots */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {SLOT_LABELS.map((label, slot) => {
          const gen = slotMap.get(slot);
          const isPending = pendingSlot === slot;
          const isSaving = savingSlot === slot;
          return (
            <div
              key={slot}
              className={`glass-card rounded-2xl p-3 border transition-all ${
                isPending ? "border-primary shadow-[0_0_24px_hsl(var(--primary)/0.4)]" : "border-border/40"
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] uppercase tracking-wider font-display text-muted-foreground">
                  Slot {slot + 1} · {label}
                </span>
                {isSaving && <Loader2 className="w-3 h-3 animate-spin text-primary" />}
              </div>
              <div className="aspect-square rounded-xl overflow-hidden bg-muted/30 relative mb-2">
                {gen?.image_url ? (
                  <img src={gen.image_url} alt="" className="w-full h-full object-contain" />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
                    <ImageIcon className="w-8 h-8 opacity-40" />
                  </div>
                )}
              </div>
              <div className="flex gap-1">
                <Button
                  size="sm"
                  variant={isPending ? "jinn" : "outline"}
                  className="flex-1 h-7 text-xs"
                  onClick={() => setPendingSlot(isPending ? null : slot)}
                >
                  {isPending ? "Picking…" : gen ? "Change" : "Pick"}
                </Button>
                {refUrlFor(gen) && (
                  <Button
                    size="sm"
                    variant={cropSlot === slot ? "jinn" : "outline"}
                    className="h-7 w-7 p-0"
                    onClick={() => openCrop(slot)}
                    title="Crop reference thumbnail"
                  >
                    <Crop className="w-3.5 h-3.5" />
                  </Button>
                )}
                {gen && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 w-7 p-0"
                    onClick={() => clearSlot(slot)}
                    title="Clear slot"
                  >
                    <X className="w-3.5 h-3.5 text-destructive" />
                  </Button>
                )}
              </div>

              {cropSlot === slot && refUrlFor(gen) && (
                <div className="mt-3 pt-3 border-t border-border/40 space-y-2">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Reference thumbnail
                  </div>
                  <div className="w-24 h-24 mx-auto rounded-xl overflow-hidden border border-border/40 bg-muted/30">
                    <img
                      src={refUrlFor(gen)!}
                      alt=""
                      className="w-full h-full object-cover"
                      style={refCropStyle(crop)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-muted-foreground">Zoom {crop.scale.toFixed(2)}×</label>
                    <Slider value={[crop.scale]} min={1} max={3} step={0.05}
                      onValueChange={(v) => setCrop({ ...crop, scale: v[0] })} />
                    <label className="text-[10px] text-muted-foreground">Horizontal {Math.round(crop.x)}%</label>
                    <Slider value={[crop.x]} min={0} max={100} step={1}
                      onValueChange={(v) => setCrop({ ...crop, x: v[0] })} />
                    <label className="text-[10px] text-muted-foreground">Vertical {Math.round(crop.y)}%</label>
                    <Slider value={[crop.y]} min={0} max={100} step={1}
                      onValueChange={(v) => setCrop({ ...crop, y: v[0] })} />
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" variant="jinn" className="flex-1 h-7 text-xs" onClick={() => saveCrop(slot)}>
                      Save crop
                    </Button>
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setCrop(DEFAULT_REF_CROP)}>
                      Reset
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Picker */}
      {pendingSlot !== null && (
        <div className="glass-card rounded-2xl p-4 border border-primary/40">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <h3 className="font-display text-sm">
              Pick a design for <span className="text-primary">{SLOT_LABELS[pendingSlot]}</span>
            </h3>
            <div className="relative flex-1 min-w-[180px] max-w-sm ml-auto">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search…" className="pl-10 h-8 text-xs" />
            </div>
            <Button variant="ghost" size="sm" className="h-8" onClick={() => setPendingSlot(null)}>
              Cancel
            </Button>
          </div>

          {filtered.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-6">No generations match.</p>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2 max-h-[60vh] overflow-y-auto pr-1">
              {filtered.map(g => {
                const isAssigned = assignedGenIds.has(g.id);
                return (
                  <button
                    key={g.id}
                    onClick={() => assignToSlot(pendingSlot, g.id)}
                    className={`group relative aspect-square rounded-lg overflow-hidden border-2 transition-all ${
                      isAssigned ? "border-primary/60 opacity-60" : "border-border/30 hover:border-primary"
                    }`}
                    title={g.prompt ?? ""}
                  >
                    {g.image_url && (
                      <img src={g.image_url} alt="" className="w-full h-full object-contain bg-muted/30" loading="lazy" />
                    )}
                    {isAssigned && (
                      <div className="absolute top-1 right-1 bg-primary text-primary-foreground rounded-full w-5 h-5 flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-background/90 to-transparent p-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <p className="text-[9px] text-foreground line-clamp-2">{g.prompt}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AdminFrontend;
