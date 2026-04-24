import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Search, Plus, Minus, Shield, ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

interface UserRow {
  id: string; email: string; full_name: string; created_at: string;
  roles: string[]; balance: number; lifetime_spent: number; plan_name: string | null;
}

const AdminUsers = () => {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [q, setQ] = useState("");
  const [adjusting, setAdjusting] = useState<string | null>(null);

  const load = async () => {
    const { data, error } = await supabase.rpc("admin_list_users_full");
    if (error) { toast.error(error.message); return; }
    setUsers((data ?? []) as any);
  };
  useEffect(() => { load(); }, []);

  const adjustCredits = async (userId: string) => {
    const input = prompt("Adjust credits by (positive or negative number):");
    if (!input) return;
    const delta = parseInt(input, 10);
    if (isNaN(delta)) { toast.error("Invalid number"); return; }
    const reason = prompt("Reason:") ?? "manual";
    setAdjusting(userId);
    const { error } = await supabase.rpc("admin_adjust_credits", {
      _user_id: userId, _delta: delta, _reason: reason,
    });
    setAdjusting(null);
    if (error) { toast.error(error.message); return; }
    toast.success(`Adjusted ${delta} credits`);
    load();
  };

  const toggleAdmin = async (userId: string, isAdmin: boolean) => {
    const { error } = await supabase.rpc("admin_set_role", {
      _user_id: userId, _role: "admin", _action: isAdmin ? "revoke" : "grant",
    });
    if (error) { toast.error(error.message); return; }
    toast.success(isAdmin ? "Admin removed" : "Admin granted");
    load();
  };

  const filtered = users.filter(u =>
    !q || u.email?.toLowerCase().includes(q.toLowerCase()) || u.full_name?.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="space-y-4">
      <div className="flex gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search by email or name…" className="pl-10" />
        </div>
      </div>

      <div className="glass-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-card/60 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left p-3">User</th>
                <th className="text-left p-3">Plan</th>
                <th className="text-right p-3">Credits</th>
                <th className="text-right p-3">Spent</th>
                <th className="text-left p-3">Roles</th>
                <th className="text-right p-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {filtered.map(u => {
                const isAdmin = u.roles.includes("admin");
                return (
                  <tr key={u.id} className="hover:bg-card/30">
                    <td className="p-3">
                      <div className="font-medium">{u.full_name || "—"}</div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                    </td>
                    <td className="p-3 text-xs">{u.plan_name ?? <span className="text-muted-foreground">free</span>}</td>
                    <td className="p-3 text-right font-display tabular-nums">{u.balance.toLocaleString()}</td>
                    <td className="p-3 text-right tabular-nums text-muted-foreground">{u.lifetime_spent.toLocaleString()}</td>
                    <td className="p-3">
                      <div className="flex gap-1 flex-wrap">
                        {u.roles.map(r => (
                          <span key={r} className={`text-xs px-2 py-0.5 rounded-full ${r === "admin" ? "bg-jinn-violet/20 text-primary" : "bg-secondary"}`}>{r}</span>
                        ))}
                      </div>
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <Button size="sm" variant="ghost" onClick={() => adjustCredits(u.id)} disabled={adjusting === u.id} title="Adjust credits">
                        <Sparkles2 />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => toggleAdmin(u.id, isAdmin)} title={isAdmin ? "Remove admin" : "Grant admin"}>
                        {isAdmin ? <ShieldOff className="w-4 h-4" /> : <Shield className="w-4 h-4" />}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && <p className="p-6 text-center text-muted-foreground text-sm">No users found.</p>}
      </div>
    </div>
  );
};

const Sparkles2 = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 3v18M3 12h18"/></svg>
);

export default AdminUsers;
