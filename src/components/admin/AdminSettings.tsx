import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Save, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface Cfg { key: string; value: any; description: string | null; }

const AdminSettings = () => {
  const [cfg, setCfg] = useState<Record<string, any>>({});
  const [descs, setDescs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const { data } = await supabase.from("app_config").select("*");
    const c: Record<string, any> = {}, d: Record<string, string> = {};
    (data ?? []).forEach((r: any) => { c[r.key] = r.value; d[r.key] = r.description ?? ""; });
    setCfg(c); setDescs(d);
  };
  useEffect(() => { load(); }, []);

  const updateValue = (key: string, value: any) => setCfg({ ...cfg, [key]: value });

  const saveAll = async () => {
    setLoading(true);
    for (const [key, value] of Object.entries(cfg)) {
      await supabase.from("app_config").update({ value, updated_at: new Date().toISOString() }).eq("key", key);
    }
    setLoading(false);
    toast.success("Settings saved");
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="glass-card rounded-2xl p-6 space-y-4">
        <h3 className="font-display text-lg">Generation settings</h3>

        <div>
          <Label>Default model</Label>
          <select
            value={typeof cfg.default_model === "string" ? cfg.default_model : "gpt-image-2.6-sunburst"}
            onChange={e => updateValue("default_model", e.target.value)}
            className="w-full mt-1 h-10 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="gpt-image-2.6-sunburst">gpt-image-2.6-sunburst (default, quality-first)</option>
            <option value="gpt-image-2.6-flare">gpt-image-2.6-flare (fast, best all-round)</option>
            <option value="gpt-image-2.5-flare">gpt-image-2.5-flare</option>
            <option value="gpt-image-2.5-sunburst">gpt-image-2.5-sunburst (quality-first)</option>
            <option value="gpt-image-1">gpt-image-1 (high quality, expensive)</option>
            <option value="gpt-image-2">gpt-image-2 (fast, cheap)</option>
            <option value="nano-banana">Nano Banana (Gemini 2.5)</option>
            <option value="nano-banana-pro">Nano Banana Pro (Gemini 3, premium)</option>
          </select>
          <p className="text-xs text-muted-foreground mt-1">{descs.default_model}</p>
        </div>

        <div>
          <Label>Guest free generations</Label>
          <Input type="number" value={cfg.guest_free_generations ?? 1} onChange={e => updateValue("guest_free_generations", parseInt(e.target.value) || 0)} />
          <p className="text-xs text-muted-foreground mt-1">{descs.guest_free_generations}</p>
        </div>

        <div>
          <Label>Signup bonus credits</Label>
          <Input type="number" value={cfg.signup_bonus_credits ?? 10} onChange={e => updateValue("signup_bonus_credits", parseInt(e.target.value) || 0)} />
          <p className="text-xs text-muted-foreground mt-1">{descs.signup_bonus_credits}</p>
        </div>

        <div>
          <Label>Model costs (credits per generation)</Label>
          <div className="grid grid-cols-2 gap-2 mt-1">
            {Object.entries(cfg.model_costs ?? {}).map(([model, credits]) => (
              <div key={model} className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground w-32 truncate">{model}</span>
                <Input
                  type="number"
                  value={credits as number}
                  onChange={e => updateValue("model_costs", { ...cfg.model_costs, [model]: parseInt(e.target.value) || 0 })}
                />
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground mt-1">{descs.model_costs}</p>
        </div>

        <Button variant="jinn" onClick={saveAll} disabled={loading}>
          <Save className="w-4 h-4 mr-1" /> Save settings
        </Button>
      </div>

      <div className="glass-card rounded-2xl p-6">
        <h3 className="font-display text-lg mb-2 flex items-center gap-2"><Info className="w-4 h-4" /> Payments</h3>
        <p className="text-sm text-muted-foreground mb-3">
          Stripe payments for credit purchases & subscriptions are not yet enabled. Once you enable Stripe via Lovable's built-in integration, the Pricing page checkout buttons will activate. The credit packs and plans you've defined in <strong>Credits</strong> will be linked to Stripe products automatically.
        </p>
      </div>
    </div>
  );
};

export default AdminSettings;
