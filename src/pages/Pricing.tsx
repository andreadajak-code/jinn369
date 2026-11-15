import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check, Sparkles, Zap, Crown, Flame } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { toast } from "sonner";

interface Plan {
  id: string; slug: string; name: string; description: string;
  monthly_credits: number; price_cents: number; currency: string;
  badge?: string; features: string[];
}
interface Pack {
  id: string; slug: string; name: string; description: string;
  credits: number; price_cents: number; currency: string; badge?: string;
}

const planIcon = (slug: string) =>
  slug === "spark" ? Zap : slug === "mystic" ? Sparkles : Crown;

const Pricing = () => {
  const { user } = useAuth();
  const nav = useNavigate();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [packs, setPacks] = useState<Pack[]>([]);
  const [tab, setTab] = useState<"plans" | "packs">("plans");

  useEffect(() => {
    (async () => {
      const [{ data: pl }, { data: pk }] = await Promise.all([
        supabase.from("credit_plans").select("*").eq("is_visible", true).order("sort_order"),
        supabase.from("credit_packs").select("*").eq("is_visible", true).order("sort_order"),
      ]);
      setPlans((pl ?? []) as any);
      setPacks((pk ?? []) as any);
    })();
  }, []);

  const handlePurchase = (kind: "plan" | "pack", item: Plan | Pack) => {
    if (!user) {
      nav("/auth", { state: { from: "/pricing" } });
      return;
    }
    toast.info("Payments coming soon — we're connecting Stripe shortly. Your account is ready.");
  };

  const fmt = (cents: number, currency: string) =>
    `${currency === "EUR" ? "€" : currency} ${(cents / 100).toFixed(2)}`;

  return (
    <div className="min-h-screen relative">
      <Header />
      <main className="relative z-10 pt-32 pb-20 px-4">
        <div className="container mx-auto max-w-6xl">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-12">
            <h1 className="font-display text-4xl md:text-6xl font-bold text-gradient-violet mb-4">
              Fuel Your Magic
            </h1>
            <p className="text-muted-foreground max-w-2xl mx-auto text-lg">
              Credits power every wish. Pick a monthly plan for steady creativity, or grab a one-time pack.
            </p>
          </motion.div>

          {/* Tab toggle */}
          <div className="flex justify-center mb-10">
            <div className="inline-flex bg-card/40 backdrop-blur-md rounded-full p-1 border border-border/40">
              <button
                onClick={() => setTab("plans")}
                className={`px-6 py-2 rounded-full text-sm font-display uppercase tracking-wider transition-all ${tab === "plans" ? "bg-gradient-to-r from-jinn-violet to-jinn-violet-glow text-primary-foreground shadow-glow-violet" : "text-muted-foreground"}`}
              >Subscriptions</button>
              <button
                onClick={() => setTab("packs")}
                className={`px-6 py-2 rounded-full text-sm font-display uppercase tracking-wider transition-all ${tab === "packs" ? "bg-gradient-to-r from-jinn-ember to-jinn-ember-glow text-primary-foreground shadow-glow-ember" : "text-muted-foreground"}`}
              >One-time packs</button>
            </div>
          </div>

          {tab === "plans" && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {plans.map((plan, i) => {
                const Icon = planIcon(plan.slug);
                const featured = plan.badge === "Popular";
                return (
                  <motion.div
                    key={plan.id}
                    initial={{ opacity: 0, y: 30 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.1 }}
                    className={`relative glass-card glow-tilt glow-shimmer rounded-2xl p-8 ${featured ? "glow-selected border-primary/60 shadow-glow-violet md:scale-[1.03]" : ""}`}
                  >
                    {plan.badge && (
                      <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-jinn-violet to-jinn-violet-glow text-primary-foreground text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">{plan.badge}</div>
                    )}
                    <Icon className={`w-10 h-10 mb-4 ${featured ? "text-primary" : "text-accent"}`} />
                    <h3 className="glow-lift font-display text-2xl font-bold mb-1">{plan.name}</h3>
                    <p className="text-muted-foreground text-sm mb-6">{plan.description}</p>
                    <div className="mb-6">
                      <span className="text-4xl font-bold font-display">{fmt(plan.price_cents, plan.currency)}</span>
                      <span className="text-muted-foreground text-sm">/month</span>
                    </div>
                    <ul className="space-y-3 mb-8">
                      {plan.features.map((f, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-sm">
                          <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                    <Button
                      variant={featured ? "jinn" : "outline"}
                      className="w-full"
                      onClick={() => handlePurchase("plan", plan)}
                    >Subscribe</Button>
                  </motion.div>
                );
              })}
            </div>
          )}

          {tab === "packs" && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {packs.map((pack, i) => (
                <motion.div
                  key={pack.id}
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.1 }}
                  className={`relative glass-card glow-tilt glow-shimmer rounded-2xl p-8 ${pack.badge === "Popular" ? "glow-selected border-accent/60 shadow-glow-ember md:scale-[1.03]" : ""}`}
                >
                  {pack.badge && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-jinn-ember to-jinn-ember-glow text-primary-foreground text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">{pack.badge}</div>
                  )}
                  <Flame className="w-10 h-10 mb-4 text-accent" />
                  <h3 className="glow-lift font-display text-2xl font-bold mb-1">{pack.name}</h3>
                  <p className="text-muted-foreground text-sm mb-6">{pack.description}</p>
                  <div className="mb-6">
                    <span className="text-4xl font-bold font-display">{fmt(pack.price_cents, pack.currency)}</span>
                  </div>
                  <div className="text-2xl font-display text-gradient-ember mb-6">
                    {pack.credits.toLocaleString()} credits
                  </div>
                  <Button variant="ember" className="w-full" onClick={() => handlePurchase("pack", pack)}>
                    Buy pack
                  </Button>
                </motion.div>
              ))}
            </div>
          )}

          <div className="mt-16 text-center text-sm text-muted-foreground max-w-2xl mx-auto">
            <p>Each generation uses between 10 and 80 credits depending on the model. Background removal and other extras use a few credits each. Your credits never expire — purchased credits roll over month to month.</p>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Pricing;
