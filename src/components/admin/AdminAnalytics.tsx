import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Sparkles, ShoppingCart, Users, Image, TrendingUp, AlertCircle } from "lucide-react";

const Stat = ({ icon: Icon, label, value, sub, color = "violet" }: any) => (
  <div className="glass-card rounded-2xl p-5">
    <div className="flex items-start justify-between">
      <div>
        <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className="text-3xl font-display font-bold mt-1">{value}</p>
        {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
      </div>
      <Icon className={`w-8 h-8 ${color === "ember" ? "text-accent" : "text-primary"}`} />
    </div>
  </div>
);

const AdminAnalytics = () => {
  const [stats, setStats] = useState({
    users: 0, orders: 0, revenue: 0, gens24h: 0, gensTotal: 0, guests: 0,
    creditsOutstanding: 0, ordersPending: 0,
  });

  useEffect(() => {
    (async () => {
      const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const [users, orders, gens24h, gensTotal, guests, balances, pendingOrders] = await Promise.all([
        supabase.rpc("admin_list_users_full"),
        supabase.from("orders").select("total,status"),
        supabase.from("generations").select("id", { count: "exact", head: true }).gte("created_at", since24h),
        supabase.from("generations").select("id", { count: "exact", head: true }),
        supabase.from("guest_usage").select("id", { count: "exact", head: true }),
        supabase.from("credit_balances").select("balance"),
        supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "pending"),
      ]);

      const orderRows = (orders.data ?? []) as any[];
      const revenue = orderRows.filter(o => o.status !== "cancelled").reduce((s, o) => s + Number(o.total ?? 0), 0);
      const credits = (balances.data ?? []).reduce((s: number, r: any) => s + (r.balance ?? 0), 0);

      setStats({
        users: (users.data ?? []).length,
        orders: orderRows.length,
        revenue,
        gens24h: gens24h.count ?? 0,
        gensTotal: gensTotal.count ?? 0,
        guests: guests.count ?? 0,
        creditsOutstanding: credits,
        ordersPending: pendingOrders.count ?? 0,
      });
    })();
  }, []);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Stat icon={Users} label="Users" value={stats.users.toLocaleString()} />
        <Stat icon={ShoppingCart} label="Orders" value={stats.orders.toLocaleString()} sub={`${stats.ordersPending} pending`} color="ember" />
        <Stat icon={TrendingUp} label="Revenue" value={`€${stats.revenue.toFixed(2)}`} color="ember" />
        <Stat icon={Sparkles} label="Credits outstanding" value={stats.creditsOutstanding.toLocaleString()} />
        <Stat icon={Image} label="Generations (24h)" value={stats.gens24h.toLocaleString()} />
        <Stat icon={Image} label="Generations (all)" value={stats.gensTotal.toLocaleString()} />
        <Stat icon={Users} label="Guest visitors" value={stats.guests.toLocaleString()} sub="unique fingerprints" />
        <Stat icon={AlertCircle} label="Pending orders" value={stats.ordersPending.toLocaleString()} color="ember" />
      </div>
      <div className="glass-card rounded-2xl p-6">
        <h3 className="font-display text-lg mb-2">Quick tips</h3>
        <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
          <li>Generation costs: GPT Image 2 / Nano Banana ~10 credits, GPT Image 1 ~50, Nano Banana Pro ~80. Background removal ~5. Adjust in Settings.</li>
          <li>Guests get 3 free generations and 3 free background removals, then must sign up. Signup grants 150 free credits.</li>
          <li>Hook up Stripe in Settings → Payments to start selling credit packs and subscriptions.</li>
        </ul>
      </div>
    </div>
  );
};

export default AdminAnalytics;
