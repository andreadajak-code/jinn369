import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, ChevronRight, ShoppingBag, Plus, Minus, Wand2, Loader2, Sparkles, X, RefreshCcw, Expand, Shrink } from "lucide-react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MysticalBackground from "@/components/3d/MysticalBackground";
import { ShopScene } from "@/components/3d/ShopScene";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { PRODUCTS, PRODUCT_LIST, type ProductId } from "@/data/products";
import { useCart } from "@/lib/cart";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const SUGGESTIONS = [
  "Cosmic genie in violet smoke",
  "Sacred geometry mandala",
  "Phoenix rising from embers",
  "Mystical eye constellation",
];

const PRODUCT_KEYS: ProductId[] = ["hoodie", "tshirt", "cap", "bottle"];

const Shop = () => {
  const [viewMode, setViewMode] = useState<"showcase" | "customizing">("showcase");
  const [selected, setSelected] = useState<ProductId>("tshirt");
  const product = PRODUCTS[selected];

  const [color, setColor] = useState<string>(() => product.colors[0]?.hex ?? "#231f20");
  const [size, setSize] = useState<string>(product.sizes[0]);
  const [design, setDesign] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [activeZone, setActiveZone] = useState<"front" | "back">("front");
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [prompt, setPrompt] = useState("");
  const [generating, setGenerating] = useState(false);

  const { addItem } = useCart();

  const defaultZoneFor = (id: ProductId): "front" | "back" =>
    id === "hoodie" || id === "tshirt" ? "back" : "front";

  const handleProductChange = (id: ProductId) => {
    setSelected(id);
    const p = PRODUCTS[id];
    setColor(p.colors[0]?.hex ?? "#231f20");
    setSize(p.sizes[0]);
    setQuantity(1);
    setActiveZone(defaultZoneFor(id));
  };

  // Click on a product in showcase → switch into customizer for that product
  const handleSceneSelect = (id: ProductId) => {
    if (viewMode === "showcase") {
      handleProductChange(id);
      setViewMode("customizing");
    } else {
      handleProductChange(id);
    }
  };

  const cycleProduct = (dir: "next" | "prev") => {
    const i = PRODUCT_KEYS.indexOf(selected);
    const n = dir === "next" ? (i + 1) % PRODUCT_KEYS.length : (i - 1 + PRODUCT_KEYS.length) % PRODUCT_KEYS.length;
    handleProductChange(PRODUCT_KEYS[n]);
  };

  const colorName = useMemo(
    () => product.colors.find((c) => c.hex === color)?.name,
    [product, color],
  );

  const generate = async (text: string) => {
    if (!text.trim()) {
      toast.error("Describe what you want to summon");
      return;
    }
    setGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-design", {
        body: { prompt: text },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (!data?.imageUrl) throw new Error("No image returned");
      setDesign(data.imageUrl);
      toast.success("Design summoned ✨");
    } catch (e: any) {
      const msg = e?.message || "Failed to generate";
      if (msg.includes("Rate limit")) toast.error("Slow down — try again in a moment.");
      else if (msg.includes("credits")) toast.error("AI credits exhausted.");
      else toast.error(msg);
    } finally {
      setGenerating(false);
    }
  };

  const handleAddToCart = () => {
    addItem({
      id: `${product.id}-${color}-${size}-${design ? design.slice(-12) : "blank"}`,
      name: product.name,
      price: product.price,
      size,
      color: colorName,
      quantity,
      image: design || "",
      designUrl: design || undefined,
    });
    toast.success(`${product.name} added to cart`);
  };

  const isCustomizing = viewMode === "customizing";

  return (
    <div className="min-h-screen bg-background overflow-x-hidden relative">
      <MysticalBackground />
      <Header />

      <main className="pt-16 relative z-10">
        {/* 3D Viewer — full width hero */}
        <section
          className={
            isFullscreen
              ? "fixed inset-0 z-[100] w-screen h-screen overflow-hidden bg-background"
              : "relative w-full h-[75vh] sm:h-[85vh] overflow-hidden"
          }
        >
          {/* Customizer-only: Prev / Next product arrows */}
          <AnimatePresence>
            {isCustomizing && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-x-0 top-1/2 -translate-y-1/2 z-30 flex justify-between px-4 md:px-8 pointer-events-none"
              >
                <button
                  onClick={() => cycleProduct("prev")}
                  aria-label="Previous product"
                  className="pointer-events-auto w-12 h-12 md:w-16 md:h-16 bg-background/20 backdrop-blur-md border border-white/30 flex items-center justify-center text-foreground hover:bg-primary hover:text-primary-foreground hover:border-primary transition-all hover:scale-110 shadow-glow-violet"
                >
                  <ChevronLeft className="w-7 h-7 md:w-9 md:h-9" />
                </button>
                <button
                  onClick={() => cycleProduct("next")}
                  aria-label="Next product"
                  className="pointer-events-auto w-12 h-12 md:w-16 md:h-16 bg-background/20 backdrop-blur-md border border-white/30 flex items-center justify-center text-foreground hover:bg-primary hover:text-primary-foreground hover:border-primary transition-all hover:scale-110 shadow-glow-violet"
                >
                  <ChevronRight className="w-7 h-7 md:w-9 md:h-9" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Customizer-only: Title & Price overlays */}
          <AnimatePresence>
            {isCustomizing && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 z-20 pointer-events-none container mx-auto px-4 sm:px-6 md:px-8"
              >
                <div className="relative w-full h-full flex flex-col justify-between pt-6 sm:pt-10 md:pt-16 pb-56">
                  <div className="flex justify-between items-start w-full gap-2">
                    <motion.h1
                      key={`title-${selected}`}
                      initial={{ opacity: 0, x: -50 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="font-display text-2xl sm:text-4xl md:text-6xl font-bold uppercase tracking-wider text-gradient-violet drop-shadow-lg w-[55%] md:w-[45%] leading-[0.95]"
                    >
                      {product.name}
                    </motion.h1>
                    <motion.div
                      key={`price-${selected}`}
                      initial={{ opacity: 0, x: 50 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="font-display text-2xl sm:text-4xl md:text-6xl font-bold uppercase text-gradient-ember drop-shadow-md whitespace-nowrap"
                    >
                      €{product.price.toFixed(2)}
                    </motion.div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Showcase-only: back button to return to showcase from customizer is bottom-left */}
          <AnimatePresence>
            {isCustomizing && (
              <motion.button
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                onClick={() => setViewMode("showcase")}
                className="absolute top-4 left-4 z-40 px-4 py-2 rounded-full bg-background/30 backdrop-blur-md border border-white/20 text-xs font-display uppercase tracking-widest text-foreground hover:bg-primary hover:text-primary-foreground hover:border-primary transition-all flex items-center gap-2"
              >
                <ChevronLeft className="w-4 h-4" /> All products
              </motion.button>
            )}
          </AnimatePresence>

          {/* 3D Scene */}
          <div className="absolute inset-0 z-10">
            <ShopScene
              onSelectProduct={handleSceneSelect}
              selectedProduct={selected}
              isCustomizing={isCustomizing}
              selectedColor={color}
              selectedDesign={design || undefined}
              designs={design ? { front: design, back: design } : undefined}
              activeZone={activeZone}
              isFullscreen={isFullscreen}
              mode={viewMode}
              hasUserInteracted={isCustomizing}
            />
          </div>

          {/* Showcase-only: hint overlay */}
          <AnimatePresence>
            {!isCustomizing && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                className="absolute bottom-8 left-0 right-0 z-20 flex flex-col items-center pointer-events-none"
              >
                <h2 className="font-display text-3xl md:text-5xl font-bold uppercase tracking-wider text-gradient-violet drop-shadow-lg">
                  Shop All
                </h2>
                <p className="text-muted-foreground text-sm md:text-base mt-2">
                  Tap a product to summon your design
                </p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Customizer-only: Floating bottom controls (color picker + AI prompt) */}
          <AnimatePresence>
            {isCustomizing && (
              <motion.div
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 30 }}
                className="absolute bottom-4 left-0 right-0 z-40 flex flex-col items-center justify-end pointer-events-none"
              >
                <div className="pointer-events-auto w-full max-w-3xl px-4 flex flex-col items-center gap-3">
                  {/* Color picker with Front/Back toggle (left) and Expand (right) */}
                  <div className="flex items-center gap-2">
                    {!isFullscreen && (selected === "hoodie" || selected === "tshirt") ? (
                      <button
                        onClick={() => setActiveZone(activeZone === "front" ? "back" : "front")}
                        className="w-11 h-11 rounded-full bg-background/40 hover:bg-primary hover:text-primary-foreground backdrop-blur-md text-foreground transition-all shadow-lg border border-primary/20 group flex items-center justify-center shrink-0"
                        title={activeZone === "front" ? "Switch to Back" : "Switch to Front"}
                        aria-label={activeZone === "front" ? "Switch to Back" : "Switch to Front"}
                      >
                        <RefreshCcw className="w-5 h-5 group-hover:rotate-180 transition-transform duration-500" />
                      </button>
                    ) : null}

                    {product.colors.length > 0 && (
                      <div className="flex gap-2 bg-background/30 backdrop-blur-md p-3 rounded-full border border-primary/20 shadow-2xl">
                        {product.colors.map((c) => (
                          <button
                            key={c.hex}
                            onClick={() => setColor(c.hex)}
                            aria-label={c.name}
                            title={c.name}
                            className={`w-7 h-7 md:w-8 md:h-8 rounded-full border transition-transform hover:scale-110 ${
                              color === c.hex
                                ? "ring-2 ring-primary scale-110 shadow-glow-violet border-white/50"
                                : "border-white/20 opacity-80 hover:opacity-100"
                            }`}
                            style={{ backgroundColor: c.hex }}
                          />
                        ))}
                      </div>
                    )}

                    <button
                      onClick={() => setIsFullscreen((v) => !v)}
                      className="w-11 h-11 rounded-full bg-background/40 hover:bg-primary hover:text-primary-foreground backdrop-blur-md text-foreground transition-all shadow-lg border border-primary/20 group flex items-center justify-center shrink-0"
                      title={isFullscreen ? "Exit fullscreen" : "Expand 3D view"}
                      aria-label={isFullscreen ? "Exit fullscreen" : "Expand 3D view"}
                    >
                      {isFullscreen ? (
                        <Shrink className="w-5 h-5 group-hover:scale-110 transition-transform" />
                      ) : (
                        <Expand className="w-5 h-5 group-hover:scale-110 transition-transform" />
                      )}
                    </button>
                  </div>


                  {/* AI prompt bar */}
                  <div className="w-full bg-background/40 backdrop-blur-xl border border-primary/20 rounded-2xl shadow-2xl p-3">
                    <div className="flex items-center gap-2 mb-2 px-1">
                      <Sparkles className="w-4 h-4 text-primary" />
                      <span className="font-display text-xs uppercase tracking-[0.2em] text-foreground/90">
                        Summon a design
                      </span>
                      {design && (
                        <button
                          onClick={() => setDesign(null)}
                          className="ml-auto text-[10px] uppercase tracking-widest text-muted-foreground hover:text-foreground flex items-center gap-1"
                        >
                          <X className="w-3 h-3" /> Clear
                        </button>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Textarea
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            generate(prompt);
                          }
                        }}
                        placeholder="A celestial wolf howling at twin moons..."
                        rows={1}
                        className="min-h-[44px] max-h-[88px] resize-none bg-background/40 border-border/40 text-sm flex-1"
                        disabled={generating}
                      />
                      <Button
                        variant="jinn"
                        onClick={() => generate(prompt)}
                        disabled={generating || !prompt.trim()}
                        className="h-auto px-4 self-stretch"
                      >
                        {generating ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span className="hidden sm:inline">Summoning…</span>
                          </>
                        ) : (
                          <>
                            <Wand2 className="w-4 h-4" />
                            <span className="hidden sm:inline">Generate</span>
                          </>
                        )}
                      </Button>
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {SUGGESTIONS.map((s) => (
                        <button
                          key={s}
                          onClick={() => { setPrompt(s); generate(s); }}
                          disabled={generating}
                          className="text-[10px] px-2.5 py-1 rounded-full border border-border/40 text-muted-foreground hover:text-foreground hover:border-primary/60 transition-colors disabled:opacity-50 uppercase tracking-wider"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Showcase: tagline + shipping */}
        <AnimatePresence mode="wait">
          {!isCustomizing ? (
            <motion.section
              key="showcase-info"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="container mx-auto px-4 py-16 text-center"
            >
              <p className="text-muted-foreground max-w-xl mx-auto">
                Wear what you imagine. Summon a design from the ether and project it onto premium apparel.
              </p>
              <div className="mt-10 text-xs uppercase tracking-[0.3em] text-muted-foreground">
                7 Continents · Jinn
                <div className="text-foreground font-display mt-1">Shipping Worldwide</div>
              </div>
            </motion.section>
          ) : (
            <motion.section
              key="customizer-info"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="container mx-auto px-4 py-12 md:py-16"
            >
              <div className="max-w-4xl mx-auto space-y-8">
                {/* Product selector tabs */}
                <div className="flex justify-center">
                  <div className="inline-flex rounded-full p-1 glass-card flex-wrap">
                    {PRODUCT_LIST.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => handleProductChange(p.id)}
                        className={`px-5 py-2 rounded-full font-display uppercase tracking-widest text-xs transition-all ${
                          selected === p.id
                            ? "bg-gradient-to-r from-primary to-primary/70 text-primary-foreground shadow-glow-violet"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Size + Qty + Add to Cart row */}
                <div className="flex flex-col xl:flex-row items-stretch xl:items-end gap-4">
                  <div className="flex flex-col sm:flex-row gap-4 w-full xl:w-auto shrink-0 justify-center">
                    {/* Size */}
                    {product.sizes.length > 1 && (
                      <div className="flex-1 sm:flex-none flex flex-col gap-2 min-w-[200px]">
                        <label className="text-xs font-display uppercase tracking-widest text-muted-foreground px-1">Size</label>
                        <div className="flex justify-between items-center gap-2 bg-background/40 backdrop-blur-sm border border-border/50 rounded-lg px-2 py-1.5">
                          {product.sizes.map((s) => (
                            <button
                              key={s}
                              onClick={() => setSize(s)}
                              className={`min-w-[40px] h-10 px-2 rounded-md font-display text-xs transition-all ${
                                size === s
                                  ? "bg-gradient-to-r from-primary to-primary/70 text-primary-foreground shadow-glow-violet"
                                  : "text-muted-foreground hover:text-foreground hover:bg-primary/10"
                              }`}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Quantity */}
                    <div className="flex-1 sm:flex-none flex flex-col gap-2 min-w-[140px]">
                      <label className="text-xs font-display uppercase tracking-widest text-muted-foreground px-1">Quantity</label>
                      <div className="flex items-center justify-between bg-background/40 backdrop-blur-sm border border-border/50 rounded-lg p-1.5 h-[52px]">
                        <button
                          onClick={() => setQuantity(Math.max(1, quantity - 1))}
                          className="w-10 h-full flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="flex-1 text-center font-display text-lg">{quantity}</span>
                        <button
                          onClick={() => setQuantity(quantity + 1)}
                          className="w-10 h-full flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Add to Cart */}
                  <div className="flex-1 min-w-0 flex flex-col gap-2">
                    <label className="text-xs font-display uppercase tracking-widest text-muted-foreground px-1 sm:invisible">.</label>
                    <Button variant="jinn" size="lg" className="w-full h-[52px] text-base" onClick={handleAddToCart}>
                      <ShoppingBag className="w-5 h-5" />
                      Add to Cart
                      <span className="mx-2 opacity-50">|</span>
                      <span className="tabular-nums">€{(product.price * quantity).toFixed(2)}</span>
                    </Button>
                  </div>
                </div>

                {/* Description */}
                <div className="glass-card rounded-2xl p-6 md:p-8">
                  <h2 className="font-display text-2xl font-bold mb-3">{product.name}</h2>
                  <p className="text-muted-foreground leading-relaxed">{product.description}</p>
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>
      <Footer />
    </div>
  );
};

export default Shop;
