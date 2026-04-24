import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Sparkles, ShoppingBag, History, ArrowUpRight } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useCredits } from "@/lib/credits";
import { supabase } from "@/integrations/supabase/client";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Navigate } from "react-router-dom";

interface LedgerEntry { id: string; delta: number; reason: string; created_at: string; }
interface Order { id: string; total: number; status: string; created_at: string; items: any[]; }

const Account = () => {
  const { user, loading } = useAuth();
  const { balance } = useCredits();
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [{ data: l }, { data: o }] = await Promise.all([
        supabase.from("credit_ledger").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(20),
        supabase.from("orders").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(10),
      ]);
      setLedger((l ?? []) as any);
      setOrders((o ?? []) as any);
    })();
  }, [user]);

  if (!loading && !user) return <Navigate to="/auth" replace state={{ from: "/account" }} />;

  return (
    <div className="min-h-screen relative">
      <Header />
      <main className="relative z-10 pt-32 pb-20 px-4">
        <div className="container mx-auto max-w-5xl">
          <motion.h1 initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="font-display text-4xl font-bold text-gradient-violet mb-2">My Account</motion.h1>
          <p className="text-muted-foreground mb-8">{user?.email}</p>

          {/* Balance card */}
          <div className="glass-card rounded-2xl p-6 mb-8 flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground uppercase tracking-wider mb-1">Credit balance</p>
              <p className="text-5xl font-display font-bold text-gradient-ember">{balance ?? "—"}</p>
            </div>
            <Link to="/pricing">
              <Button variant="ember"><Sparkles className="w-4 h-4 mr-1" /> Buy more credits</Button>
            </Link>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {/* Recent activity */}
            <div className="glass-card rounded-2xl p-6">
              <h2 className="font-display text-xl mb-4 flex items-center gap-2"><History className="w-5 h-5" /> Recent credit activity</h2>
              {ledger.length === 0 ? (
                <p className="text-muted-foreground text-sm">No activity yet.</p>
              ) : (
                <ul className="divide-y divide-border/30">
                  {ledger.map(e => (
                    <li key={e.id} className="py-2 flex justify-between items-center text-sm">
                      <div>
                        <div className="capitalize">{e.reason.replace(/[:_]/g, " ")}</div>
                        <div className="text-xs text-muted-foreground">{new Date(e.created_at).toLocaleString()}</div>
                      </div>
                      <span className={`font-bold ${e.delta > 0 ? "text-primary" : "text-accent"}`}>
                        {e.delta > 0 ? "+" : ""}{e.delta}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Orders */}
            <div className="glass-card rounded-2xl p-6">
              <h2 className="font-display text-xl mb-4 flex items-center gap-2"><ShoppingBag className="w-5 h-5" /> Orders</h2>
              {orders.length === 0 ? (
                <p className="text-muted-foreground text-sm">No orders yet.</p>
              ) : (
                <ul className="divide-y divide-border/30">
                  {orders.map(o => (
                    <li key={o.id} className="py-3 flex justify-between items-center text-sm">
                      <div>
                        <div className="font-medium">€{Number(o.total).toFixed(2)} <span className="text-xs text-muted-foreground ml-1">· {o.items?.length ?? 0} items</span></div>
                        <div className="text-xs text-muted-foreground">{new Date(o.created_at).toLocaleDateString()}</div>
                      </div>
                      <span className="text-xs px-2 py-1 rounded-full bg-secondary capitalize">{o.status}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Account;
