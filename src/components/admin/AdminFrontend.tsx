import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, Search, X, Check, Sparkles, Image as ImageIcon, Crop, Clapperboard } from "lucide-react";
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

interface PickRow {
  role: string;
  generation_id: string;
  ref_crop: unknown;
}

const SLOT_LABELS = [
  "T-shirt 1", "T-shirt 2",
  "Hoodie 1", "Hoodie 2",
  "Cap 1", "Cap 2",
  "Bottle 1", "Bottle 2",
];

/** Every scene of the homepage animation, in the order it appears. */
const ROLES = [
  { role: "main", label: "First wish", hint: "Conjured from the typed prompt" },
  { role: "style0", label: "Style switch 1", hint: "First design in the style menu" },
  { role: "style1", label: "Style switch 2", hint: "Second design in the style menu" },
  { role: "style2", label: "Style switch 3", hint: "Third design in the style menu" },
  { role: "ref", label: "Reference wish", hint: "Conjured from the reference photo" },
];

const roleLabel = (role: string) => ROLES.find((r) => r.role === role)?.label ?? role;

/** A design slot: one of the 8 showcase slots, or one animation scene. */
type Target = { kind: "slot"; slot: number } | { kind: "role"; role: string };

const targetKey = (t: Target) => (t.kind === "slot" ? `slot-${t.slot}` : `role-${t.role}`);
const targetLabel = (t: Target) => (t.kind === "slot" ? SLOT_LABELS[t.slot] : roleLabel(t.role));
const sameTarget = (a: Target | null, b: Target | null) =>
  !!a && !!b && a.kind === b.kind && (a.kind === "slot" ? b.kind === "slot" && a.slot === b.slot : b.kind === "role" && a.role === b.role);

const refUrlFor = (gen: Gen | undefined) =>
  (gen?.reference_image_urls && gen.reference_image_urls[0]) || gen?.original_image_url || null;

/** Searchable gallery of generated designs. */
const DesignPicker = ({
  title, items, assigned, onPick, onCancel,
}: {
  title: string;
  items: Gen[];
  assigned: Set<string>;
  onPick: (genId: string) => void;
  onCancel: () => void;
}) => {
  const [q, setQ] = useState("");
  const filtered = items.filter((g) => {
    if (!q) return true;
    const ql = q.toLowerCase();
    return (
      g.prompt?.toLowerCase().includes(ql) ||
      g.user_email?.toLowerCase().includes(ql) ||
      g.style?.toLowerCase().includes(ql) ||
      g.model?.toLowerCase().includes(ql)
    );
  });

  return (
    <div className="glass-card rounded-2xl p-4 border border-primary/40">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <h3 className="font-display text-sm">{title}</h3>
        <div className="relative flex-1 min-w-[180px] max-w-sm ml-auto">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="pl-10 h-8 text-xs" />
        </div>
        <Button variant="ghost" size="sm" className="h-8" onClick={onCancel}>
          Cancel
        </Button>
      </div>

      {filtered.length === 0 ? (
        <p className="text-center text-sm text-muted-foreground py-6">No generations match.</p>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2 max-h-[60vh] overflow-y-auto pr-1">
          {filtered.map((g) => {
            const isAssigned = assigned.has(g.id);
            return (
              <button
                key={g.id}
                onClick={() => onPick(g.id)}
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
  );
};

/** Zoom / pan controls for a reference thumbnail. */
const CropPanel = ({
  url, crop, setCrop, onSave, onReset, saving,
}: {
  url: string;
  crop: RefCrop;
  setCrop: (c: RefCrop) => void;
  onSave: () => void;
  onReset: () => void;
  saving: boolean;
}) => (
  <div className="mt-3 pt-3 border-t border-border/40 space-y-2">
    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
      Reference thumbnail
    </div>
    <div className="w-24 h-24 mx-auto rounded-xl overflow-hidden border border-border/40 bg-muted/30">
      <img src={url} alt="" className="w-full h-full object-cover" style={refCropStyle(crop)} />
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
      <Button size="sm" variant="jinn" className="flex-1 h-7 text-xs" onClick={onSave} disabled={saving}>
        {saving ? "Saving…" : "Save crop"}
      </Button>
      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onReset}>
        Reset
      </Button>
    </div>
  </div>
);

const AdminFrontend = () => {
  const [items, setItems] = useState<Gen[]>([]);
  const [showcase, setShowcase] = useState<ShowcaseRow[]>([]);
  const [picks, setPicks] = useState<PickRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<Target | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [cropTarget, setCropTarget] = useState<Target | null>(null);
  const [crop, setCrop] = useState<RefCrop>(DEFAULT_REF_CROP);

  const load = async () => {
    setLoading(true);
    const [genRes, showRes, pickRes] = await Promise.all([
      supabase.rpc("admin_list_generations", { _limit: 500, _offset: 0 }),
      supabase.from("hero_showcase").select("id, slot, generation_id, ref_crop").order("slot"),
      supabase.from("home_animation_slots").select("role, generation_id, ref_crop").order("role"),
    ]);
    if (genRes.error) toast.error(genRes.error.message);
    if (showRes.error) toast.error(showRes.error.message);
    if (pickRes.error) toast.error(pickRes.error.message);
    setItems(((genRes.data ?? []) as any[]).filter((g) => g.success && g.image_url));
    setShowcase((showRes.data ?? []) as any);
    setPicks((pickRes.data ?? []) as any);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const genById = useMemo(() => new Map(items.map((g) => [g.id, g])), [items]);

  const slotMap = useMemo(() => {
    const m = new Map<number, Gen | undefined>();
    for (const row of showcase) m.set(row.slot, genById.get(row.generation_id));
    return m;
  }, [showcase, genById]);

  const pickMap = useMemo(() => {
    const m = new Map<string, { gen: Gen | undefined; row: PickRow }>();
    for (const row of picks) m.set(row.role, { gen: genById.get(row.generation_id), row });
    return m;
  }, [picks, genById]);

  const assignedGenIds = useMemo(
    () => new Set([...showcase.map((r) => r.generation_id), ...picks.map((r) => r.generation_id)]),
    [showcase, picks]
  );

  const assign = async (target: Target, genId: string) => {
    const key = targetKey(target);
    setSaving(key);
    const now = new Date().toISOString();
    const { error } = target.kind === "slot"
      ? await supabase.from("hero_showcase")
          .upsert({ slot: target.slot, generation_id: genId, updated_at: now }, { onConflict: "slot" })
      : await supabase.from("home_animation_slots")
          .upsert({ role: target.role, generation_id: genId, updated_at: now }, { onConflict: "role" });
    setSaving(null);
    if (error) { toast.error(error.message); return; }
    toast.success(`Assigned to ${targetLabel(target)}`);
    setPending(null);
    load();
  };

  const clear = async (target: Target) => {
    const key = targetKey(target);
    setSaving(key);
    const { error } = target.kind === "slot"
      ? await supabase.from("hero_showcase").delete().eq("slot", target.slot)
      : await supabase.from("home_animation_slots").delete().eq("role", target.role);
    setSaving(null);
    if (error) { toast.error(error.message); return; }
    toast.success("Cleared");
    if (sameTarget(cropTarget, target)) setCropTarget(null);
    load();
  };

  const openCrop = (target: Target) => {
    if (sameTarget(cropTarget, target)) { setCropTarget(null); return; }
    const raw = target.kind === "slot"
      ? showcase.find((r) => r.slot === target.slot)?.ref_crop
      : picks.find((r) => r.role === target.role)?.ref_crop;
    setCrop(parseRefCrop(raw));
    setCropTarget(target);
  };

  const saveCrop = async (target: Target) => {
    const key = targetKey(target);
    setSaving(key);
    const now = new Date().toISOString();
    const { error } = target.kind === "slot"
      ? await supabase.from("hero_showcase")
          .update({ ref_crop: crop as any, updated_at: now }).eq("slot", target.slot)
      : await supabase.from("home_animation_slots")
          .update({ ref_crop: crop as any, updated_at: now }).eq("role", target.role);
    setSaving(null);
    if (error) { toast.error(error.message); return; }
    toast.success("Crop saved");
    setCropTarget(null);
    load();
  };

  if (loading) {
    return <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-8">
      {/* ---------------------------------------------------------- */}
      {/* Homepage animation — one design per scene                    */}
      {/* ---------------------------------------------------------- */}
      <div className="space-y-4">
        <div>
          <h2 className="font-display text-xl mb-1 flex items-center gap-2">
            <Clapperboard className="w-5 h-5 text-primary" /> Homepage Animation
          </h2>
          <p className="text-xs text-muted-foreground">
            Choose the design each scene shows. The typed prompt, the style names and the reference
            photo all come from the designs you pick here.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {ROLES.map(({ role, label, hint }) => {
            const entry = pickMap.get(role);
            const gen = entry?.gen;
            const target: Target = { kind: "role", role };
            const isPending = sameTarget(pending, target);
            const isSaving = saving === targetKey(target);
            const refUrl = refUrlFor(gen);
            return (
              <div
                key={role}
                className={`glass-card rounded-2xl p-3 border transition-all ${
                  isPending ? "border-primary shadow-[0_0_24px_hsl(var(--primary)/0.4)]" : "border-border/40"
                }`}
              >
                <div className="flex items-center justify-between mb-1 gap-1">
                  <span className="text-[10px] uppercase tracking-wider font-display text-muted-foreground truncate">
                    {label}
                  </span>
                  {isSaving && <Loader2 className="w-3 h-3 animate-spin text-primary shrink-0" />}
                </div>
                <p className="text-[10px] text-muted-foreground/80 mb-2 line-clamp-2">{hint}</p>
                <div className="aspect-square rounded-xl overflow-hidden bg-muted/30 relative mb-2">
                  {gen?.image_url ? (
                    <img src={gen.image_url} alt="" className="w-full h-full object-contain" />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
                      <ImageIcon className="w-8 h-8 opacity-40" />
                    </div>
                  )}
                </div>
                {gen?.style && (
                  <div className="text-[10px] uppercase tracking-wider text-primary/80 mb-2 truncate">
                    {gen.style}
                  </div>
                )}
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant={isPending ? "jinn" : "outline"}
                    className="flex-1 h-7 text-xs"
                    onClick={() => setPending(isPending ? null : target)}
                  >
                    {isPending ? "Picking…" : gen ? "Change" : "Pick"}
                  </Button>
                  {role === "ref" && refUrl && (
                    <Button
                      size="sm"
                      variant={sameTarget(cropTarget, target) ? "jinn" : "outline"}
                      className="h-7 w-7 p-0"
                      onClick={() => openCrop(target)}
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
                      onClick={() => clear(target)}
                      title="Clear"
                    >
                      <X className="w-3.5 h-3.5 text-destructive" />
                    </Button>
                  )}
                </div>

                {sameTarget(cropTarget, target) && refUrl && (
                  <CropPanel
                    url={refUrl}
                    crop={crop}
                    setCrop={setCrop}
                    saving={isSaving}
                    onSave={() => saveCrop(target)}
                    onReset={() => setCrop(DEFAULT_REF_CROP)}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ---------------------------------------------------------- */}
      {/* Hero showcase — the 8 featured designs                       */}
      {/* ---------------------------------------------------------- */}
      <div className="space-y-4">
        <div>
          <h2 className="font-display text-xl mb-1 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary" /> Hero Showcase
          </h2>
          <p className="text-xs text-muted-foreground">
            The 8 featured designs (2 per product). Any scene you leave unset above falls back to
            one of these.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {SLOT_LABELS.map((label, slot) => {
            const gen = slotMap.get(slot);
            const target: Target = { kind: "slot", slot };
            const isPending = sameTarget(pending, target);
            const isSaving = saving === targetKey(target);
            const refUrl = refUrlFor(gen);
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
                    onClick={() => setPending(isPending ? null : target)}
                  >
                    {isPending ? "Picking…" : gen ? "Change" : "Pick"}
                  </Button>
                  {refUrl && (
                    <Button
                      size="sm"
                      variant={sameTarget(cropTarget, target) ? "jinn" : "outline"}
                      className="h-7 w-7 p-0"
                      onClick={() => openCrop(target)}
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
                      onClick={() => clear(target)}
                      title="Clear slot"
                    >
                      <X className="w-3.5 h-3.5 text-destructive" />
                    </Button>
                  )}
                </div>

                {sameTarget(cropTarget, target) && refUrl && (
                  <CropPanel
                    url={refUrl}
                    crop={crop}
                    setCrop={setCrop}
                    saving={isSaving}
                    onSave={() => saveCrop(target)}
                    onReset={() => setCrop(DEFAULT_REF_CROP)}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Picker */}
      {pending && (
        <DesignPicker
          title={`Pick a design for ${targetLabel(pending)}`}
          items={items}
          assigned={assignedGenIds}
          onPick={(genId) => assign(pending, genId)}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  );
};

export default AdminFrontend;
