import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Plus, Trash2, Edit, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

type Pack = { id?: string; slug: string; name: string; description: string; credits: number; price_cents: number; currency: string; badge?: string | null; sort_order: number; is_visible: boolean; stripe_price_id?: string | null; };
type Plan = { id?: string; slug: string; name: string; description: string; monthly_credits: number; price_cents: number; currency: string; badge?: string | null; sort_order: number; is_visible: boolean; stripe_price_id?: string | null; features: string[]; };

const AdminCredits = () => {
  const [packs, setPacks] = useState<Pack[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [editingPack, setEditingPack] = useState<Pack | null>(null);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);

  const load = async () => {
    const [{ data: pk }, { data: pl }] = await Promise.all([
      supabase.from("credit_packs").select("*").order("sort_order"),
      supabase.from("credit_plans").select("*").order("sort_order"),
    ]);
    setPacks((pk ?? []) as any);
    setPlans((pl ?? []) as any);
  };
  useEffect(() => { load(); }, []);

  const savePack = async () => {
    if (!editingPack) return;
    const { error } = editingPack.id
      ? await supabase.from("credit_packs").update(editingPack).eq("id", editingPack.id)
      : await supabase.from("credit_packs").insert(editingPack);
    if (error) { toast.error(error.message); return; }
    toast.success("Saved"); setEditingPack(null); load();
  };

  const savePlan = async () => {
    if (!editingPlan) return;
    const features = Array.isArray(editingPlan.features) ? editingPlan.features
      : (editingPlan.features as any).split("\n").filter((l: string) => l.trim());
    const { error } = editingPlan.id
      ? await supabase.from("credit_plans").update({ ...editingPlan, features }).eq("id", editingPlan.id)
      : await supabase.from("credit_plans").insert({ ...editingPlan, features });
    if (error) { toast.error(error.message); return; }
    toast.success("Saved"); setEditingPlan(null); load();
  };

  const removePack = async (id: string) => { if (!confirm("Delete?")) return; await supabase.from("credit_packs").delete().eq("id", id); load(); };
  const removePlan = async (id: string) => { if (!confirm("Delete?")) return; await supabase.from("credit_plans").delete().eq("id", id); load(); };

  return (
    <div className="space-y-8">
      {/* PACKS */}
      <section>
        <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
          <h3 className="font-display text-base sm:text-lg">One-time credit packs</h3>
          <Button size="sm" variant="jinn" onClick={() => setEditingPack({ slug: "", name: "", description: "", credits: 0, price_cents: 0, currency: "EUR", sort_order: 0, is_visible: true, badge: "" })}>
            <Plus className="w-4 h-4 mr-1" /> New pack
          </Button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {packs.map(p => (
            <div key={p.id} className={`glass-card rounded-xl p-4 ${!p.is_visible ? "opacity-50" : ""}`}>
              <div className="font-display font-bold">{p.name}</div>
              <div className="text-2xl font-display text-gradient-ember">€{(p.price_cents/100).toFixed(2)}</div>
              <div className="text-sm text-muted-foreground mb-2">{p.credits.toLocaleString()} credits</div>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => setEditingPack(p)}><Edit className="w-4 h-4" /></Button>
                <Button size="sm" variant="ghost" onClick={() => removePack(p.id!)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* PLANS */}
      <section>
        <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
          <h3 className="font-display text-base sm:text-lg">Subscription plans</h3>
          <Button size="sm" variant="jinn" onClick={() => setEditingPlan({ slug: "", name: "", description: "", monthly_credits: 0, price_cents: 0, currency: "EUR", sort_order: 0, is_visible: true, badge: "", features: [] })}>
            <Plus className="w-4 h-4 mr-1" /> New plan
          </Button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {plans.map(p => (
            <div key={p.id} className={`glass-card rounded-xl p-4 ${!p.is_visible ? "opacity-50" : ""}`}>
              <div className="font-display font-bold">{p.name}</div>
              <div className="text-2xl font-display text-gradient-violet">€{(p.price_cents/100).toFixed(2)}/mo</div>
              <div className="text-sm text-muted-foreground mb-2">{p.monthly_credits.toLocaleString()} credits/mo</div>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => setEditingPlan(p)}><Edit className="w-4 h-4" /></Button>
                <Button size="sm" variant="ghost" onClick={() => removePlan(p.id!)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* PACK editor */}
      <Dialog open={!!editingPack} onOpenChange={(o) => !o && setEditingPack(null)}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto w-[calc(100vw-1.5rem)]">
          <DialogHeader><DialogTitle>{editingPack?.id ? "Edit" : "New"} pack</DialogTitle></DialogHeader>
          {editingPack && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><Label>Name</Label><Input value={editingPack.name} onChange={e => setEditingPack({ ...editingPack, name: e.target.value })} /></div>
                <div><Label>Slug</Label><Input value={editingPack.slug} onChange={e => setEditingPack({ ...editingPack, slug: e.target.value })} /></div>
              </div>
              <div><Label>Description</Label><Input value={editingPack.description} onChange={e => setEditingPack({ ...editingPack, description: e.target.value })} /></div>
              <div className="grid grid-cols-3 gap-3">
                <div><Label>Credits</Label><Input type="number" value={editingPack.credits} onChange={e => setEditingPack({ ...editingPack, credits: parseInt(e.target.value) || 0 })} /></div>
                <div><Label>Price (cents)</Label><Input type="number" value={editingPack.price_cents} onChange={e => setEditingPack({ ...editingPack, price_cents: parseInt(e.target.value) || 0 })} /></div>
                <div><Label>Currency</Label><Input value={editingPack.currency} onChange={e => setEditingPack({ ...editingPack, currency: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div><Label>Badge</Label><Input value={editingPack.badge ?? ""} onChange={e => setEditingPack({ ...editingPack, badge: e.target.value })} /></div>
                <div><Label>Sort</Label><Input type="number" value={editingPack.sort_order} onChange={e => setEditingPack({ ...editingPack, sort_order: parseInt(e.target.value) || 0 })} /></div>
                <div><Label>Stripe price ID</Label><Input value={editingPack.stripe_price_id ?? ""} onChange={e => setEditingPack({ ...editingPack, stripe_price_id: e.target.value })} /></div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={editingPack.is_visible} onChange={e => setEditingPack({ ...editingPack, is_visible: e.target.checked })} /> Visible
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingPack(null)}>Cancel</Button>
            <Button variant="jinn" onClick={savePack}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* PLAN editor */}
      <Dialog open={!!editingPlan} onOpenChange={(o) => !o && setEditingPlan(null)}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto w-[calc(100vw-1.5rem)]">
          <DialogHeader><DialogTitle>{editingPlan?.id ? "Edit" : "New"} plan</DialogTitle></DialogHeader>
          {editingPlan && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><Label>Name</Label><Input value={editingPlan.name} onChange={e => setEditingPlan({ ...editingPlan, name: e.target.value })} /></div>
                <div><Label>Slug</Label><Input value={editingPlan.slug} onChange={e => setEditingPlan({ ...editingPlan, slug: e.target.value })} /></div>
              </div>
              <div><Label>Description</Label><Input value={editingPlan.description} onChange={e => setEditingPlan({ ...editingPlan, description: e.target.value })} /></div>
              <div className="grid grid-cols-3 gap-3">
                <div><Label>Credits/mo</Label><Input type="number" value={editingPlan.monthly_credits} onChange={e => setEditingPlan({ ...editingPlan, monthly_credits: parseInt(e.target.value) || 0 })} /></div>
                <div><Label>Price (cents)</Label><Input type="number" value={editingPlan.price_cents} onChange={e => setEditingPlan({ ...editingPlan, price_cents: parseInt(e.target.value) || 0 })} /></div>
                <div><Label>Currency</Label><Input value={editingPlan.currency} onChange={e => setEditingPlan({ ...editingPlan, currency: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div><Label>Badge</Label><Input value={editingPlan.badge ?? ""} onChange={e => setEditingPlan({ ...editingPlan, badge: e.target.value })} /></div>
                <div><Label>Sort</Label><Input type="number" value={editingPlan.sort_order} onChange={e => setEditingPlan({ ...editingPlan, sort_order: parseInt(e.target.value) || 0 })} /></div>
                <div><Label>Stripe price ID</Label><Input value={editingPlan.stripe_price_id ?? ""} onChange={e => setEditingPlan({ ...editingPlan, stripe_price_id: e.target.value })} /></div>
              </div>
              <div>
                <Label>Features (one per line)</Label>
                <Textarea
                  rows={5}
                  value={Array.isArray(editingPlan.features) ? editingPlan.features.join("\n") : (editingPlan.features as any) ?? ""}
                  onChange={e => setEditingPlan({ ...editingPlan, features: e.target.value as any })}
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={editingPlan.is_visible} onChange={e => setEditingPlan({ ...editingPlan, is_visible: e.target.checked })} /> Visible
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingPlan(null)}>Cancel</Button>
            <Button variant="jinn" onClick={savePlan}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminCredits;
