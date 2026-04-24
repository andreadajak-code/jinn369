import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Plus, Trash2, Edit, EyeOff, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";

interface Product {
  id: string; slug: string; name: string; description: string; price: number;
  badge: string | null; sizes: string[]; colors: string[]; image_url: string;
  stock_status: string; stock_quantity: number; is_visible: boolean; sort_order: number;
  collection: string;
}

const empty: Partial<Product> = {
  slug: "", name: "", description: "", price: 0, badge: "",
  sizes: [], colors: [], image_url: "", stock_status: "instock",
  stock_quantity: 0, is_visible: true, sort_order: 0, collection: "classic",
};

const AdminProducts = () => {
  const [items, setItems] = useState<Product[]>([]);
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [open, setOpen] = useState(false);

  const load = async () => {
    const { data } = await supabase.from("products").select("*").order("sort_order");
    setItems((data ?? []) as any);
  };
  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!editing?.name || !editing?.slug) { toast.error("Name & slug required"); return; }
    const payload = {
      ...editing,
      sizes: typeof (editing as any).sizesInput === "string"
        ? (editing as any).sizesInput.split(",").map((s: string) => s.trim()).filter(Boolean)
        : editing.sizes,
      colors: typeof (editing as any).colorsInput === "string"
        ? (editing as any).colorsInput.split(",").map((s: string) => s.trim()).filter(Boolean)
        : editing.colors,
      updated_at: new Date().toISOString(),
    };
    delete (payload as any).sizesInput;
    delete (payload as any).colorsInput;

    const { error } = editing.id
      ? await supabase.from("products").update(payload).eq("id", editing.id)
      : await supabase.from("products").insert(payload as any);
    if (error) { toast.error(error.message); return; }
    toast.success("Saved");
    setOpen(false); setEditing(null); load();
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this product?")) return;
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Deleted"); load();
  };

  const toggleVisible = async (p: Product) => {
    await supabase.from("products").update({ is_visible: !p.is_visible }).eq("id", p.id);
    load();
  };

  const openEdit = (p?: Product) => {
    setEditing(p ? { ...p, sizesInput: (p.sizes ?? []).join(", "), colorsInput: (p.colors ?? []).join(", ") } as any : { ...empty });
    setOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="text-sm text-muted-foreground">{items.length} products</div>
        <Button variant="jinn" size="sm" onClick={() => openEdit()}><Plus className="w-4 h-4 mr-1" /> New product</Button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map(p => (
          <div key={p.id} className={`glass-card rounded-2xl p-4 ${!p.is_visible ? "opacity-50" : ""}`}>
            <div className="aspect-square bg-secondary rounded-lg mb-3 overflow-hidden flex items-center justify-center">
              {p.image_url ? <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" /> : <span className="text-muted-foreground text-xs">No image</span>}
            </div>
            <div className="font-display font-bold">{p.name}</div>
            <div className="text-xs text-muted-foreground mb-2">€{Number(p.price).toFixed(2)} · {p.collection}</div>
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => openEdit(p)}><Edit className="w-4 h-4" /></Button>
              <Button size="sm" variant="ghost" onClick={() => toggleVisible(p)}>{p.is_visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}</Button>
              <Button size="sm" variant="ghost" onClick={() => remove(p.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing?.id ? "Edit" : "New"} product</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Name</Label><Input value={editing.name ?? ""} onChange={e => setEditing({ ...editing, name: e.target.value })} /></div>
                <div><Label>Slug</Label><Input value={editing.slug ?? ""} onChange={e => setEditing({ ...editing, slug: e.target.value })} /></div>
              </div>
              <div><Label>Description</Label><Textarea value={editing.description ?? ""} onChange={e => setEditing({ ...editing, description: e.target.value })} /></div>
              <div className="grid grid-cols-3 gap-3">
                <div><Label>Price (€)</Label><Input type="number" step="0.01" value={editing.price ?? 0} onChange={e => setEditing({ ...editing, price: parseFloat(e.target.value) || 0 })} /></div>
                <div><Label>Stock</Label><Input type="number" value={editing.stock_quantity ?? 0} onChange={e => setEditing({ ...editing, stock_quantity: parseInt(e.target.value) || 0 })} /></div>
                <div><Label>Sort order</Label><Input type="number" value={editing.sort_order ?? 0} onChange={e => setEditing({ ...editing, sort_order: parseInt(e.target.value) || 0 })} /></div>
              </div>
              <div><Label>Image URL</Label><Input value={editing.image_url ?? ""} onChange={e => setEditing({ ...editing, image_url: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Sizes (comma-separated)</Label><Input value={(editing as any).sizesInput ?? ""} onChange={e => setEditing({ ...editing, sizesInput: e.target.value } as any)} /></div>
                <div><Label>Colors (comma-separated)</Label><Input value={(editing as any).colorsInput ?? ""} onChange={e => setEditing({ ...editing, colorsInput: e.target.value } as any)} /></div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div><Label>Collection</Label><Input value={editing.collection ?? ""} onChange={e => setEditing({ ...editing, collection: e.target.value })} /></div>
                <div><Label>Badge</Label><Input value={editing.badge ?? ""} onChange={e => setEditing({ ...editing, badge: e.target.value })} /></div>
                <div><Label>Stock status</Label><Input value={editing.stock_status ?? "instock"} onChange={e => setEditing({ ...editing, stock_status: e.target.value })} /></div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={editing.is_visible ?? true} onChange={e => setEditing({ ...editing, is_visible: e.target.checked })} /> Visible
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="jinn" onClick={save}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminProducts;
