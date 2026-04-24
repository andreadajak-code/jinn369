import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Plus, Trash2, Edit, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

interface Collection {
  id: string; slug: string; name: string; description: string;
  image_url: string; is_visible: boolean; sort_order: number;
}

const AdminCollections = () => {
  const [items, setItems] = useState<Collection[]>([]);
  const [editing, setEditing] = useState<Partial<Collection> | null>(null);
  const [open, setOpen] = useState(false);

  const load = async () => {
    const { data } = await supabase.from("collections").select("*").order("sort_order");
    setItems((data ?? []) as any);
  };
  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!editing?.name || !editing?.slug) { toast.error("Name & slug required"); return; }
    const { error } = editing.id
      ? await supabase.from("collections").update(editing).eq("id", editing.id)
      : await supabase.from("collections").insert(editing as any);
    if (error) { toast.error(error.message); return; }
    toast.success("Saved"); setOpen(false); setEditing(null); load();
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this collection?")) return;
    await supabase.from("collections").delete().eq("id", id);
    load();
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="text-sm text-muted-foreground">{items.length} collections</div>
        <Button variant="jinn" size="sm" onClick={() => { setEditing({ is_visible: true, sort_order: 0 }); setOpen(true); }}>
          <Plus className="w-4 h-4 mr-1" /> New collection
        </Button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map(c => (
          <div key={c.id} className={`glass-card rounded-2xl p-4 ${!c.is_visible ? "opacity-50" : ""}`}>
            <div className="aspect-video bg-secondary rounded-lg mb-3 overflow-hidden flex items-center justify-center">
              {c.image_url ? <img src={c.image_url} alt={c.name} className="w-full h-full object-cover" /> : <span className="text-muted-foreground text-xs">No image</span>}
            </div>
            <div className="font-display font-bold">{c.name}</div>
            <div className="text-xs text-muted-foreground mb-2">/{c.slug}</div>
            <p className="text-xs text-muted-foreground line-clamp-2 mb-2">{c.description}</p>
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => { setEditing(c); setOpen(true); }}><Edit className="w-4 h-4" /></Button>
              <Button size="sm" variant="ghost" onClick={() => remove(c.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing?.id ? "Edit" : "New"} collection</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Name</Label><Input value={editing.name ?? ""} onChange={e => setEditing({ ...editing, name: e.target.value })} /></div>
                <div><Label>Slug</Label><Input value={editing.slug ?? ""} onChange={e => setEditing({ ...editing, slug: e.target.value })} /></div>
              </div>
              <div><Label>Description</Label><Textarea value={editing.description ?? ""} onChange={e => setEditing({ ...editing, description: e.target.value })} /></div>
              <div><Label>Image URL</Label><Input value={editing.image_url ?? ""} onChange={e => setEditing({ ...editing, image_url: e.target.value })} /></div>
              <div><Label>Sort order</Label><Input type="number" value={editing.sort_order ?? 0} onChange={e => setEditing({ ...editing, sort_order: parseInt(e.target.value) || 0 })} /></div>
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

export default AdminCollections;
