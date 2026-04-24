import { useState } from "react";
import { Wand2, Loader2, X, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Props {
  currentDesign: string | null;
  onDesignGenerated: (url: string) => void;
  onClear: () => void;
}

const SUGGESTIONS = [
  "A cosmic genie emerging from purple smoke",
  "Sacred geometry mandala in neon violet",
  "Phoenix rising from ember flames",
  "Mystical eye with cosmic constellation",
];

const AIDesignGenerator = ({ currentDesign, onDesignGenerated, onClear }: Props) => {
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);

  const generate = async (text: string) => {
    if (!text.trim()) {
      toast.error("Describe what you want to summon");
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-design", {
        body: { prompt: text },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (!data?.imageUrl) throw new Error("No image returned");
      onDesignGenerated(data.imageUrl);
      toast.success("Design summoned ✨");
    } catch (e: any) {
      const msg = e?.message || "Failed to generate";
      if (msg.includes("Rate limit")) toast.error("Slow down — try again in a moment.");
      else if (msg.includes("credits")) toast.error("AI credits exhausted.");
      else toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="glass-card rounded-2xl p-6">
      <div className="flex items-center gap-2 mb-1">
        <Sparkles className="w-4 h-4 text-primary" />
        <h3 className="font-display text-lg font-semibold">Summon a Design</h3>
      </div>
      <p className="text-xs text-muted-foreground mb-4">
        Describe your vision. The Jinn will manifest it onto the garment.
      </p>

      <Textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder="A celestial wolf howling at twin moons..."
        className="min-h-[88px] resize-none bg-background/40 border-border/50"
        disabled={loading}
      />

      <div className="flex gap-2 mt-3">
        <Button
          variant="jinn"
          className="flex-1"
          onClick={() => generate(prompt)}
          disabled={loading || !prompt.trim()}
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Summoning…
            </>
          ) : (
            <>
              <Wand2 className="w-4 h-4" /> Generate
            </>
          )}
        </Button>
        {currentDesign && (
          <Button variant="outline" size="icon" onClick={onClear} disabled={loading} aria-label="Clear">
            <X className="w-4 h-4" />
          </Button>
        )}
      </div>

      <div className="mt-4">
        <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Try</p>
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => { setPrompt(s); generate(s); }}
              disabled={loading}
              className="text-xs px-3 py-1.5 rounded-full border border-border/50 text-muted-foreground hover:text-foreground hover:border-primary/60 transition-colors disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {currentDesign && (
        <div className="mt-4 p-3 rounded-lg bg-background/40 border border-border/50">
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Active Design</p>
          <img src={currentDesign} alt="Generated design" className="w-full h-32 object-contain" />
        </div>
      )}
    </div>
  );
};

export default AIDesignGenerator;
