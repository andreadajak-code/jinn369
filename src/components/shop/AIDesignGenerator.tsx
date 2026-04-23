import { useState } from "react";
import { Sparkles, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Props {
  onDesignGenerated: (dataUrl: string) => void;
  currentDesign: string | null;
  onClear: () => void;
}

const SUGGESTIONS = [
  "A glowing phoenix rising from violet smoke",
  "Geometric mandala in ember orange and gold",
  "A jinn lamp wrapped in cosmic flames",
  "Minimalist Arabic calligraphy 'Wish'",
];

const AIDesignGenerator = ({ onDesignGenerated, currentDesign, onClear }: Props) => {
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);

  const handleGenerate = async () => {
    if (!prompt.trim() || loading) return;
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-design", {
        body: { prompt },
      });

      if (error) {
        const status = (error as any)?.context?.status;
        if (status === 429) toast.error("The Jinn is overwhelmed — too many wishes. Try again in a moment.");
        else if (status === 402) toast.error("AI credits exhausted. Add funds in Workspace > Usage.");
        else toast.error(error.message || "Generation failed");
        return;
      }

      if (data?.error) {
        toast.error(data.error);
        return;
      }

      const url = data?.imageUrl as string | undefined;
      if (!url) {
        toast.error("No image returned. Try a different prompt.");
        return;
      }

      onDesignGenerated(url);
      setRecent((r) => [url, ...r.filter((u) => u !== url)].slice(0, 4));
      toast.success("Wish granted ✨");
    } catch (e: any) {
      toast.error(e?.message || "Generation failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="glass-card rounded-2xl p-6 space-y-4">
      <div className="flex items-center gap-2">
        <Sparkles className="w-5 h-5 text-jinn-violet" />
        <h3 className="font-display text-lg font-semibold">Summon Your Design</h3>
      </div>
      <p className="text-muted-foreground text-sm">Describe what you want printed and the Jinn will manifest it.</p>

      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder="A cosmic phoenix wrapped in violet flames..."
        rows={3}
        disabled={loading}
        className="w-full px-4 py-3 rounded-lg bg-secondary/50 border border-border/50 text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-colors resize-none"
      />

      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setPrompt(s)}
            disabled={loading}
            className="text-xs px-3 py-1.5 rounded-full bg-secondary/50 border border-border/50 text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors"
          >
            {s}
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        <Button variant="jinn" className="flex-1" onClick={handleGenerate} disabled={loading || !prompt.trim()}>
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Summoning...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" /> Generate
            </>
          )}
        </Button>
        {currentDesign && (
          <Button variant="outline" onClick={onClear} disabled={loading}>
            <X className="w-4 h-4" /> Clear
          </Button>
        )}
      </div>

      {/* Preview canvas */}
      <div className="relative aspect-square w-full rounded-xl border border-border/50 bg-checkerboard overflow-hidden flex items-center justify-center"
        style={{
          backgroundImage:
            "linear-gradient(45deg, hsl(var(--muted)) 25%, transparent 25%), linear-gradient(-45deg, hsl(var(--muted)) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, hsl(var(--muted)) 75%), linear-gradient(-45deg, transparent 75%, hsl(var(--muted)) 75%)",
          backgroundSize: "20px 20px",
          backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0",
        }}
      >
        {currentDesign ? (
          <img src={currentDesign} alt="Generated design" className="max-w-full max-h-full object-contain" />
        ) : (
          <p className="text-muted-foreground text-sm font-display uppercase tracking-widest">Preview</p>
        )}
      </div>

      {recent.length > 0 && (
        <div>
          <p className="text-xs font-display uppercase tracking-widest text-muted-foreground mb-2">Recent Wishes</p>
          <div className="grid grid-cols-4 gap-2">
            {recent.map((url, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onDesignGenerated(url)}
                className={`aspect-square rounded-lg overflow-hidden border-2 transition-colors ${
                  url === currentDesign ? "border-primary" : "border-border/50 hover:border-primary/50"
                }`}
              >
                <img src={url} alt={`Recent ${i + 1}`} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default AIDesignGenerator;
