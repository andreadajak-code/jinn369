import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, ChevronRight, ChevronDown, ShoppingBag, Plus, Minus, Loader2, Sparkles, X, RefreshCcw, Expand, Shrink, ImagePlus, Upload, Camera, Send, Wand2, Palette, Pencil } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useRef } from "react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";

import { ShopScene } from "@/components/3d/ShopScene";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { PRODUCTS, PRODUCT_LIST, type ProductId } from "@/data/products";
import { useCart } from "@/lib/cart";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import DesignCanvas from "@/components/shop/DesignCanvas";
import SketchModal from "@/components/shop/SketchModal";
import { MysticalOverlay } from "@/components/shop/MysticalLoader";
import { MysticalCanvas } from "@/components/shop/MysticalCanvas";
import { useTypingPlaceholder } from "@/hooks/useTypingPlaceholder";
import { EXAMPLE_PROMPTS } from "@/data/examplePrompts";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { getFingerprint, useCredits } from "@/lib/credits";
import { Link } from "react-router-dom";

// Built-in style presets. "Custom" is rendered first in the dropdown so users
// immediately see they can write their own style brief, but the default
// selection is "Inkpunk" (our most popular preset).
const STYLES = [
  { id: "custom", label: "Custom", hint: "Write your own style brief" },
  { id: "inkpunk", label: "Inkpunk", hint: "Bold ink + neon accents" },
  { id: "synthwave", label: "Synthwave", hint: "80s neon retro-futurism" },
  { id: "retro", label: "Retro / Vintage", hint: "Halftone screen-print" },
  { id: "psychedelic", label: "Psychedelic", hint: "Trippy 60s poster" },
  { id: "cartoon", label: "Cartoon", hint: "Bold outlines, flat fills" },
  { id: "popart", label: "Pop Art", hint: "Halftone, primary colors" },
  { id: "quietluxury", label: "Quiet Luxury", hint: "Minimal editorial" },
  { id: "darkfeminine", label: "Dark Feminine", hint: "Gothic glamour" },
  { id: "modernnatural", label: "Modern Natural", hint: "Eco-botanical" },
  { id: "retrofuturist", label: "Retro-Futurist", hint: "Y2K streetwear" },
  { id: "twilightrave", label: "Twilight Rave", hint: "Neon forest party" },
  { id: "aidreamscape", label: "AI Dreamscape", hint: "Iridescent surrealism" },
] as const;

type StyleId = typeof STYLES[number]["id"];

const MODELS = [
  { id: "gpt-image-2.6-sunburst", label: "GPT Image 2.6 Sunburst", cost: 25, hint: "Quality-first · default · transparent" },
  { id: "gpt-image-2.6-flare", label: "GPT Image 2.6 Flare", cost: 15, hint: "Fast · best all-round · transparent" },
  { id: "gpt-image-2.5-flare", label: "GPT Image 2.5 Flare", cost: 15, hint: "Previous gen · fast · transparent" },
  { id: "gpt-image-2.5-sunburst", label: "GPT Image 2.5 Sunburst", cost: 25, hint: "Previous gen · quality · transparent" },
] as const;

type ModelId = typeof MODELS[number]["id"];

// Models that take a sketch (or reference image) as input — the GPT Image 2.5+ family.
const SKETCH_MODELS: ModelId[] = [
  "gpt-image-2.6-flare", "gpt-image-2.6-sunburst",
  "gpt-image-2.5-flare", "gpt-image-2.5-sunburst",
];

// Background removers (only used for models that don't natively produce transparency,
// i.e. everything except gpt-image-1). Lets us A/B different fal.ai cutout models.
// Background removers (only used for models that don't natively produce transparency,
// i.e. everything except gpt-image-1). Lets us A/B different fal.ai cutout models
// — exposed in the DesignCanvas so you can re-run on the same generated image.
export const BG_REMOVERS = [
  { id: "pixelcut", label: "Pixelcut", hint: "Default · fast · clean edges" },
  { id: "birefnet-matting", label: "BiRefNet Matting", hint: "Hair / fur on photos" },
  { id: "birefnet-heavy", label: "BiRefNet Heavy", hint: "Most accurate general" },
  { id: "birefnet-portrait", label: "BiRefNet Portrait", hint: "People / faces" },
  { id: "bria-rmbg-2", label: "Bria RMBG 2.0", hint: "Pro e-commerce cutouts" },
  { id: "ben-v2", label: "BEN v2", hint: "Fast · high quality" },
] as const;

export type BgRemoverId = typeof BG_REMOVERS[number]["id"];

const PRODUCT_KEYS: ProductId[] = ["hoodie", "tshirt", "cap", "bottle"];

const Shop = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [viewMode, setViewMode] = useState<"showcase" | "customizing">("showcase");
  const [selected, setSelected] = useState<ProductId>("tshirt");
  const product = PRODUCTS[selected];

  const [color, setColor] = useState<string>(() => product.colors[0]?.hex ?? "#231f20");
  const [size, setSize] = useState<string>(product.sizes[0]);
  const [design, setDesign] = useState<string | null>(null);
  // Map processed (bg-removed) URL → original URL, so we can offer a toggle to view the pre-removal image
  const [originalsMap, setOriginalsMap] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);
  const [activeZone, setActiveZone] = useState<"front" | "back">("front");
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState<StyleId>("inkpunk");
  const [customStylePrompt, setCustomStylePrompt] = useState("");
  const [enhancing, setEnhancing] = useState(false);
  const [model, setModel] = useState<ModelId>("gpt-image-2.6-sunburst");
  const [bgRemover, setBgRemover] = useState<BgRemoverId>("pixelcut");
  // Controlled open-state for the prompt-card dropdowns so we can close them
  // explicitly when the user picks/uploads — Radix's auto-close is unreliable
  // when the trigger button is inside a `pointer-events-none` ancestor.
  const [imagePopoverOpen, setImagePopoverOpen] = useState(false);
  const [modelPopoverOpen, setModelPopoverOpen] = useState(false);
  const [stylePopoverOpen, setStylePopoverOpen] = useState(false);
  const [sketchOpen, setSketchOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [composited, setComposited] = useState<string | null>(null);
  const [mysticalFrame, setMysticalFrame] = useState<string | null>(null);
  const [referenceImages, setReferenceImages] = useState<string[]>([]);
  const MAX_REFS = 4;
  const [designHistory, setDesignHistory] = useState<string[]>([]);
  const [etaSeconds, setEtaSeconds] = useState<number | null>(null);

  // Animated typing placeholder cycling through example prompts. Pauses while
  // the user is typing or generating to avoid visual conflict with their input.
  const typedPlaceholder = useTypingPlaceholder(EXAMPLE_PROMPTS, {
    paused: prompt.length > 0 || generating,
  });

  const refUploadRef = useRef<HTMLInputElement>(null);
  const refCameraRef = useRef<HTMLInputElement>(null);

  const downscaleImage = (file: File, maxDim = 1024, quality = 0.78): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result;
        if (typeof dataUrl !== "string") return reject(new Error("Read failed"));
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          if (width === 0 || height === 0) return reject(new Error("Invalid image"));
          const scale = Math.min(1, maxDim / Math.max(width, height));
          width = Math.round(width * scale);
          height = Math.round(height * scale);
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) return reject(new Error("Canvas unsupported"));
          ctx.drawImage(img, 0, 0, width, height);
          // Always re-encode to JPEG to normalise HEIC/large phone photos
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.onerror = () => reject(new Error("Image decode failed (unsupported format like HEIC?)"));
        img.src = dataUrl;
      };
      reader.onerror = () => reject(new Error("File read failed"));
      reader.readAsDataURL(file);
    });

  const handleReferenceFiles = async (files: FileList | null | undefined) => {
    if (!files || files.length === 0) return;
    const remaining = MAX_REFS - referenceImages.length;
    if (remaining <= 0) {
      toast.error(`You can attach up to ${MAX_REFS} reference images.`);
      return;
    }
    const list = Array.from(files).slice(0, remaining);
    const added: string[] = [];
    for (const file of list) {
      try {
        const dataUrl = await downscaleImage(file);
        added.push(dataUrl);
      } catch (e) {
        console.error("reference image error:", e);
        toast.error(
          file.type === "image/heic" || file.name?.toLowerCase().endsWith(".heic")
            ? "HEIC photos aren't supported. Switch your camera to JPEG or pick a different image."
            : `Couldn't read ${file.name || "that image"}.`,
        );
      }
    }
    if (added.length > 0) {
      setReferenceImages((prev) => [...prev, ...added].slice(0, MAX_REFS));
      toast.success(added.length === 1 ? "Reference image attached" : `${added.length} reference images attached`);
    }
    if (files.length > remaining) {
      toast.message(`Only ${remaining} more allowed (max ${MAX_REFS}).`);
    }
  };

  // Fetch a personalised wait-time estimate based on current model + reference image count.
  useEffect(() => {
    let cancelled = false;
    const FALLBACK_ETA: Record<string, number> = {
      "gpt-image-2.6-flare": 15,
      "gpt-image-2.6-sunburst": 20,
      "gpt-image-2.5-flare": 15,
      "gpt-image-2.5-sunburst": 20,
    };
    const fetchEta = async (attempt = 0): Promise<void> => {
      try {
        const { data, error } = await supabase.functions.invoke("get-generation-eta", {
          body: { model, referenceCount: referenceImages.length },
        });
        if (cancelled) return;
        if (error || data?.fallback) {
          // Transient runtime error — retry once, then fall back silently
          if (attempt === 0) {
            setTimeout(() => fetchEta(1), 1500);
            return;
          }
          setEtaSeconds((FALLBACK_ETA[model] ?? 30) + referenceImages.length * 5);
          return;
        }
        if (typeof data?.etaSeconds === "number") {
          setEtaSeconds(data.etaSeconds);
        }
      } catch {
        if (cancelled) return;
        setEtaSeconds((FALLBACK_ETA[model] ?? 30) + referenceImages.length * 5);
      }
    };
    const t = setTimeout(() => fetchEta(0), 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [referenceImages.length, model]);

  const formatEta = (s: number): string => {
    if (s < 10) return "a few seconds";
    if (s < 60) return `~${s} seconds`;
    const m = Math.floor(s / 60);
    const r = s % 60;
    return r === 0 ? `~${m} minute${m === 1 ? "" : "s"}` : `~${m}m ${r}s`;
  };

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

  const enhancePrompt = async () => {
    if (!prompt.trim()) {
      toast.error("Type something to enhance first");
      return;
    }
    setEnhancing(true);
    try {
      const { data, error } = await supabase.functions.invoke("enhance-prompt", {
        body: { prompt },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (typeof data?.enhanced === "string" && data.enhanced.trim()) {
        setPrompt(data.enhanced.trim());
        toast.success("Prompt enhanced ✨");
      } else {
        throw new Error("No enhanced text returned");
      }
    } catch (e: any) {
      toast.error("Couldn't enhance prompt", { description: e?.message ?? "Try again." });
    } finally {
      setEnhancing(false);
    }
  };

  const generate = async (text: string) => {
    if (!text.trim()) {
      toast.error("Describe what you want to summon");
      return;
    }
    if (style === "custom" && !customStylePrompt.trim()) {
      toast.error("Describe your custom style, or pick a preset");
      return;
    }
    setGenerating(true);
    const etaText = etaSeconds != null ? formatEta(etaSeconds) : "less than a minute";
    toast(`Your wish usually takes about ${etaText} to generate`, { duration: 6000 });
    try {
      const { data, error } = await supabase.functions.invoke("generate-design", {
        body: {
          prompt: text,
          style,
          customStylePrompt: style === "custom" ? customStylePrompt : undefined,
          model,
          bgRemover,
          referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
        },
        headers: { "x-fingerprint": getFingerprint() },
      });
      let payload: any = data;
      if (!payload && (error as any)?.context instanceof Response) {
        try { payload = await (error as any).context.clone().json(); } catch { /* ignore */ }
      }
      if (payload?.requiresAuth) {
        toast("Your free wishes are used up ✨", {
          description: payload.message ?? "Create a free account to get 150 credits free!",
          duration: 10000,
          action: {
            label: "Get 150 credits",
            onClick: () => navigate("/auth", { state: { from: "/shop" } }),
          },
        });
        navigate("/auth", { state: { from: "/shop" } });
        return;
      }
      if (payload?.requiresCredits) {
        toast.error(payload.message ?? "You're out of credits");
        navigate("/pricing");
        return;
      }

      // Detailed provider error from edge function (Gemini / OpenAI)
      const providerError = payload?.error && (payload?.message || payload?.suggestion || payload?.provider);
      if (providerError) {
        const providerLabel = payload.provider === "gemini" ? "Gemini" : payload.provider === "openai" ? "OpenAI" : "Provider";
        const modelLabel = payload.model ? ` · ${payload.model}` : "";
        const statusLabel = payload.status ? ` (HTTP ${payload.status})` : "";
        const description = [
          payload.message,
          payload.suggestion ? `Fix: ${payload.suggestion}` : null,
          payload.details ? `Details: ${String(payload.details).slice(0, 220)}` : null,
        ].filter(Boolean).join("\n");
        toast.error(`${providerLabel}${modelLabel}${statusLabel} — ${payload.error}`, {
          description,
          duration: 12000,
        });
        return;
      }

      if (error) throw error;
      if (data?.error) {
        toast.error(data.error);
        return;
      }
      if (!data?.imageUrl) throw new Error("No image returned");

      const finalUrl: string = data.imageUrl;
      const originalUrl: string | null = data.originalImageUrl ?? null;
      setDesign(finalUrl);
      setDesignHistory((h) => (h.includes(finalUrl) ? h : [...h, finalUrl]));
      if (originalUrl) {
        setOriginalsMap((prev) => ({ ...prev, [finalUrl]: originalUrl }));
        // Seed the BG-variant cache so switching back to the current remover is instant
        setBgVariantsMap((prev) => ({
          ...prev,
          [originalUrl]: { ...(prev[originalUrl] ?? {}), [bgRemover]: finalUrl },
        }));
      }
      toast.success(user ? `Design summoned ✨ (${data.balance} credits left)` : "Design summoned ✨");
    } catch (e: any) {
      const msg = e?.message || "Failed to generate";
      if (msg.includes("Rate limit")) {
        toast.error("Rate limit hit", {
          description: "The AI provider is throttling requests. Wait ~30s or try a different model.",
          duration: 10000,
        });
      } else {
        toast.error("Generation failed", {
          description: `${msg}\nFix: Try again, switch model, or simplify the prompt.`,
          duration: 10000,
        });
      }
    } finally {
      setGenerating(false);
    }
  };

  // Cache of background-removal results per original image:
  // { [originalUrl]: { [removerId]: processedUrl } }
  // Lets users switch BG removers without re-generating or polluting history.
  const [bgVariantsMap, setBgVariantsMap] = useState<Record<string, Partial<Record<BgRemoverId, string>>>>({});

  // Re-run a different background remover on the *currently displayed* design,
  // using its stored "original" (pre-removal) image. Swaps the displayed image
  // in-place — does NOT add a new entry to the generation history.
  const [reprocessingBg, setReprocessingBg] = useState(false);
  const rerunBackgroundRemoval = async (newRemoverId: BgRemoverId) => {
    setBgRemover(newRemoverId);
    if (!design) return;
    const sourceUrl = originalsMap[design] ?? design;
    if (!sourceUrl) {
      toast.error("No original image available to re-process");
      return;
    }
    // If we've already processed this original with this remover, just swap.
    const cached = bgVariantsMap[sourceUrl]?.[newRemoverId];
    if (cached) {
      setDesign(cached);
      return;
    }
    setReprocessingBg(true);
    try {
      const { data, error } = await supabase.functions.invoke("remove-background", {
        body: { imageUrl: sourceUrl, bgRemover: newRemoverId },
        headers: user ? undefined : { "x-fingerprint": getFingerprint() },
      });
      // Edge function returns 4xx with a JSON body in `data` (supabase-js attaches
      // the parsed body even on non-2xx for FunctionsHttpError). Handle both.
      const payload = (data ?? (error as any)?.context?.body ?? {}) as any;
      if (payload?.error === "guest_limit_reached") {
        toast("Your free background removals are used up ✨", {
          description: payload.message ?? "Create a free account to get 150 credits free!",
          duration: 10000,
          action: {
            label: "Get 150 credits",
            onClick: () => navigate("/auth", { state: { from: "/shop" } }),
          },
        });
        return;
      }
      if (payload?.error === "auth_required") {
        toast.error(payload.message ?? "Sign in to re-run background removal");
        return;
      }
      if (payload?.error === "insufficient_credits") {
        toast.error(payload.message ?? "Not enough credits");
        return;
      }
      if (error) throw error;
      if (!payload?.imageUrl) throw new Error(payload?.error || "No image returned");
      const newUrl: string = payload.imageUrl;
      setOriginalsMap((prev) => ({ ...prev, [newUrl]: sourceUrl }));
      setBgVariantsMap((prev) => ({
        ...prev,
        [sourceUrl]: { ...(prev[sourceUrl] ?? {}), [newRemoverId]: newUrl },
      }));
      setDesign(newUrl);
      const label = BG_REMOVERS.find((r) => r.id === newRemoverId)?.label;
      let suffix = "";
      if (user && typeof payload.cost === "number" && payload.cost > 0) {
        suffix = ` (−${payload.cost} credits)`;
      } else if (!user && typeof payload.guestRemaining === "number") {
        suffix = ` (${payload.guestRemaining} free left)`;
      }
      toast.success(`Background removed with ${label}${suffix}`);
    } catch (e: any) {
      toast.error("Background removal failed", {
        description: e?.message || "Try a different remover.",
      });
    } finally {
      setReprocessingBg(false);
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

  // "Make your wish…" texture projected onto the model before any design exists.
  // Built once as a transparent PNG data URL so it flows through the same projection
  // path as a real design (no UV drift) and the 3D scene treats it as a static design.
  const wishTexture = useMemo(() => {
    const size = 1024;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.clearRect(0, 0, size, size);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `500 ${Math.floor(size * 0.10)}px "Outfit", sans-serif`;
    ctx.fillStyle = "hsl(22, 95%, 55%)";
    ctx.fillText("Make your wish…", size / 2, size / 2, size * 0.95);
    return c.toDataURL("image/png");
  }, []);

  const hasAnyDesign = !!design || designHistory.length > 0;
  const showWishOnModel = isCustomizing && !hasAnyDesign && !generating;

  // While generating → animated sigil; before any design → "Make your wish…" projected
  // on the model; otherwise → the user's current design.
  const projectedDesign =
    (generating && mysticalFrame) ||
    composited ||
    design ||
    (showWishOnModel ? wishTexture ?? undefined : undefined);

  return (
    <div className="min-h-screen overflow-x-hidden relative">
      
      <Header />

      <main className="relative z-10">
        {/* 3D Viewer — full width hero */}
        <section
          className={
            isFullscreen
              ? "fixed inset-0 z-[100] w-screen h-screen overflow-hidden"
              : "relative w-full h-[90vh] sm:h-screen overflow-visible"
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
                <div className="relative w-full h-full flex flex-col justify-between pt-24 sm:pt-24 md:pt-32 pb-56">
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

          {/* "All products" button — fixed to header bar, left of centered logo */}
          <BackButtonPortal show={isCustomizing} onClick={() => setViewMode("showcase")} />

          {/* Fullscreen-only floating Shrink button (so user can exit fullscreen — the inline one is hidden with the rest of the controls) */}
          {isCustomizing && isFullscreen && (
            <button
              onClick={() => setIsFullscreen(false)}
              className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[110] w-11 h-11 rounded-full bg-background/40 hover:bg-accent hover:text-accent-foreground backdrop-blur-md text-foreground transition-all shadow-lg border border-accent/20 group flex items-center justify-center"
              title="Exit fullscreen"
              aria-label="Exit fullscreen"
            >
              <Shrink className="w-5 h-5 group-hover:scale-110 transition-transform" />
            </button>
          )}

          {/* 3D Scene */}
          <div className="absolute inset-0 z-10">
            <ShopScene
              onSelectProduct={handleSceneSelect}
              selectedProduct={selected}
              isCustomizing={isCustomizing}
              selectedColor={color}
              selectedDesign={projectedDesign}
              designs={projectedDesign ? { front: projectedDesign, back: projectedDesign } : undefined}
              designSourceKey={
                generating ? "__mystical__" : design ?? (showWishOnModel ? "__wish__" : null)
              }
              activeZone={activeZone}
              isFullscreen={isFullscreen}
              mode={viewMode}
              hasUserInteracted={isCustomizing}
            />
          </div>
        </section>

        {/* Customizer-only: Floating controls + product info — flows in document order so canvas pushes content down */}
        <AnimatePresence>
          {isCustomizing && !isFullscreen && (
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 30 }}
              className="relative z-40 -mt-[calc(20vh+100px)] sm:-mt-[calc(25vh+100px)] flex flex-col items-center pb-12 md:pb-16"
            >
              <div className="w-full max-w-3xl px-4 flex flex-col items-center gap-3">

                  {/* Color picker with Front/Back toggle (left) and Expand (right) */}
                  <div className="flex items-center gap-2">
                    {!isFullscreen && (selected === "hoodie" || selected === "tshirt") ? (
                      <button
                        onClick={() => setActiveZone(activeZone === "front" ? "back" : "front")}
                        className="w-11 h-11 rounded-full bg-background/40 hover:bg-accent hover:text-accent-foreground backdrop-blur-md text-foreground transition-all shadow-lg border border-accent/20 group flex items-center justify-center shrink-0"
                        title={activeZone === "front" ? "Switch to Back" : "Switch to Front"}
                        aria-label={activeZone === "front" ? "Switch to Back" : "Switch to Front"}
                      >
                        <RefreshCcw className="w-5 h-5 group-hover:rotate-180 transition-transform duration-500" />
                      </button>
                    ) : null}

                    {product.colors.length > 0 && (
                      <div className="flex gap-2 bg-background/30 backdrop-blur-md p-3 rounded-full border border-accent/20 shadow-2xl">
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
                      className="w-11 h-11 rounded-full bg-background/40 hover:bg-accent hover:text-accent-foreground backdrop-blur-md text-foreground transition-all shadow-lg border border-accent/20 group flex items-center justify-center shrink-0"
                      title="Expand 3D view"
                      aria-label="Expand 3D view"
                    >
                      <Expand className="w-5 h-5 group-hover:scale-110 transition-transform" />
                    </button>
                  </div>


                  {/* Hidden offscreen canvas: drives the animated mystical sigil
                      while generating. Rendered always so it can mount/unmount via
                      the `active` prop without re-creating the canvas. */}
                  <MysticalCanvas active={generating} etaSeconds={etaSeconds} onFrame={setMysticalFrame} />

                  {/* Touch-driven design canvas — appears once a design exists (or while generating
                      one). While generating, we overlay a loader so the canvas mirrors the 3D
                      preview behavior instead of disappearing. Only fully hidden before the
                      first generation has produced anything. */}
                  {(design || designHistory.length > 0) && (
                    <div className="w-full bg-background/40 backdrop-blur-xl border border-accent/20 rounded-2xl shadow-2xl p-3 relative">
                      <DesignCanvas
                        image={generating ? (mysticalFrame ?? design) : design}
                        originalImage={design ? originalsMap[design] ?? null : null}
                        aspect={1}
                        onComposite={setComposited}
                        onClearDesign={() => setDesign(null)}
                        onUploadDesign={(url) => {
                          setDesign(url);
                          setDesignHistory((h) => (h.includes(url) ? h : [...h, url]));
                          toast.success("Design uploaded");
                        }}
                        history={designHistory}
                        activeHistory={design}
                        onSelectHistory={(url) => setDesign(url)}
                        downloadName={`${product.id}-design.png`}
                        bgRemovers={BG_REMOVERS}
                        bgRemover={bgRemover}
                        onChangeBgRemover={rerunBackgroundRemoval}
                        bgRemoverDisabled={false}
                        bgRemoverBusy={reprocessingBg}
                      />
                    </div>
                  )}

                  {/* AI prompt bar */}
                  <div className="glow-card relative w-full bg-background/40 backdrop-blur-xl border border-accent/20 rounded-2xl shadow-2xl p-3 overflow-hidden">
                    <MysticalOverlay active={generating} etaSeconds={etaSeconds} />
                    <div className={generating ? "blur-md transition-[filter] duration-300 pointer-events-none select-none" : "transition-[filter] duration-300"}>
                    {(referenceImages.length > 0 || design) && (
                      <div className="flex items-center gap-2 mb-2 px-1 flex-wrap">
                        {referenceImages.map((src, i) => (
                          <div key={i} className="flex items-center gap-1.5 bg-background/40 border border-accent/30 rounded-full pl-1 pr-2 py-0.5">
                            <img src={src} alt={`ref ${i + 1}`} className="w-5 h-5 rounded-full object-cover" />
                            <span className="text-[10px] uppercase tracking-wider text-foreground/80">Ref {i + 1}</span>
                            <button
                              onClick={() => setReferenceImages((prev) => prev.filter((_, idx) => idx !== i))}
                              className="text-muted-foreground hover:text-foreground"
                              aria-label={`Remove reference image ${i + 1}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                        {design && referenceImages.length === 0 && (
                          <button
                            onClick={() => setDesign(null)}
                            className="ml-auto text-[10px] uppercase tracking-widest text-muted-foreground hover:text-foreground flex items-center gap-1"
                          >
                            <X className="w-3 h-3" /> Clear
                          </button>
                        )}
                      </div>
                    )}
                    <div className="w-full">
                      <div className="relative w-full">
                        <Textarea
                          value={prompt}
                          onChange={(e) => setPrompt(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              generate(prompt);
                            }
                          }}
                          placeholder={typedPlaceholder || "Make a wish..."}
                          rows={2}
                          className="min-h-[64px] max-h-[120px] resize-none bg-background/40 border-border/40 text-sm w-full pl-3 pr-12"
                          disabled={generating}
                        />
                        <button
                          type="button"
                          onClick={enhancePrompt}
                          disabled={generating || enhancing || !prompt.trim()}
                          aria-label="Enhance prompt"
                          title="Enhance prompt with AI"
                          className="absolute bottom-2 right-2 w-8 h-8 aspect-square rounded-full bg-background/70 hover:bg-accent/15 backdrop-blur-md text-foreground transition-all border border-accent/20 flex items-center justify-center shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {enhancing ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Wand2 className="w-4 h-4" />
                          )}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        {/* Add image */}
                        <Popover open={imagePopoverOpen} onOpenChange={setImagePopoverOpen}>
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              className="w-9 h-9 aspect-square rounded-full bg-background/60 hover:bg-accent hover:text-accent-foreground backdrop-blur-md text-foreground transition-all border border-accent/20 flex items-center justify-center shrink-0"
                              title="Add reference image to prompt"
                              aria-label="Add reference image"
                            >
                              <ImagePlus className="w-4 h-4" />
                            </button>
                          </PopoverTrigger>
                          <PopoverContent align="start" className="w-44 p-2 bg-background/95 backdrop-blur border-accent/20">
                            <div className="flex flex-col gap-1">
                              <button
                                onClick={() => {
                                  setImagePopoverOpen(false);
                                  refUploadRef.current?.click();
                                }}
                                className="flex items-center gap-2 px-3 py-2 rounded-md text-sm hover:bg-accent/10 text-foreground transition-colors"
                              >
                                <Upload className="w-4 h-4" /> Upload image
                              </button>
                              <button
                                onClick={() => {
                                  setImagePopoverOpen(false);
                                  refCameraRef.current?.click();
                                }}
                                className="flex items-center gap-2 px-3 py-2 rounded-md text-sm hover:bg-accent/10 text-foreground transition-colors"
                              >
                                <Camera className="w-4 h-4" /> Take picture
                              </button>
                            </div>
                          </PopoverContent>
                        </Popover>

                        {/* Sketch pad — only for models that accept sketch/image input (GPT Image 2.5+) */}
                        {SKETCH_MODELS.includes(model) && (
                          <button
                            type="button"
                            disabled={generating}
                            onClick={() => setSketchOpen(true)}
                            title="Sketch your idea"
                            aria-label="Sketch your idea"
                            className="w-9 h-9 aspect-square rounded-full bg-background/60 hover:bg-accent hover:text-accent-foreground backdrop-blur-md text-foreground transition-all border border-accent/20 flex items-center justify-center shrink-0 disabled:opacity-50"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}

                        {/* Model picker dropdown */}
                        <Popover open={modelPopoverOpen} onOpenChange={setModelPopoverOpen}>
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              disabled={generating}
                              title="Choose model"
                              aria-label="Choose model"
                              className="h-9 px-2 sm:px-3 rounded-full bg-background/60 hover:bg-accent/10 backdrop-blur-md text-foreground transition-all border border-accent/20 flex items-center gap-1.5 text-[11px] uppercase tracking-wider disabled:opacity-50 shrink-0"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-accent" />
                              <span className="hidden sm:inline truncate max-w-[120px]">
                                {MODELS.find((m) => m.id === model)?.label}
                              </span>
                              {MODELS.length > 1 && <ChevronDown className="w-3.5 h-3.5 opacity-70" />}
                            </button>
                          </PopoverTrigger>
                          <PopoverContent align="start" className="w-64 p-1.5 bg-background/95 backdrop-blur border-accent/20">
                            <div className="flex flex-col gap-0.5">
                              {MODELS.map((m) => {
                                const active = model === m.id;
                                return (
                                  <button
                                    key={m.id}
                                    type="button"
                                    onClick={() => { setModel(m.id); setModelPopoverOpen(false); }}
                                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-md text-sm transition-colors text-left ${
                                      active ? "bg-accent/15 text-foreground" : "hover:bg-accent/10 text-foreground/90"
                                    }`}
                                  >
                                    <div className="flex flex-col min-w-0">
                                      <span className="text-sm leading-tight">{m.label}</span>
                                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{m.hint}</span>
                                    </div>
                                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-muted/50 text-foreground shrink-0">
                                      {m.cost}cr
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </PopoverContent>
                        </Popover>

                        {/* BG remover picker has moved into the DesignCanvas toolbar
                            so it can be re-applied to the current image without re-generating. */}

                        {/* Style picker dropdown — same visual language as the model picker */}
                        <Popover open={stylePopoverOpen} onOpenChange={setStylePopoverOpen}>
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              disabled={generating}
                              title="Choose style"
                              aria-label="Choose style"
                              className="h-9 px-3 rounded-full bg-background/60 hover:bg-accent/10 backdrop-blur-md text-foreground transition-all border border-accent/20 flex items-center gap-1.5 text-[11px] uppercase tracking-wider disabled:opacity-50 shrink-0"
                            >
                              <Palette className="w-3.5 h-3.5 text-accent" />
                              <span className="truncate max-w-[120px]">
                                {STYLES.find((s) => s.id === style)?.label}
                              </span>
                              <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                            </button>
                          </PopoverTrigger>
                          <PopoverContent align="start" className="w-64 p-1.5 bg-background/95 backdrop-blur border-accent/20 max-h-[60vh] overflow-y-auto">
                            <div className="flex flex-col gap-0.5">
                              {STYLES.map((s) => {
                                const active = style === s.id;
                                return (
                                  <button
                                    key={s.id}
                                    type="button"
                                    onClick={() => { setStyle(s.id); setStylePopoverOpen(false); }}
                                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-md text-sm transition-colors text-left ${
                                      active ? "bg-accent/15 text-foreground" : "hover:bg-accent/10 text-foreground/90"
                                    }`}
                                  >
                                    <div className="flex flex-col min-w-0">
                                      <span className="text-sm leading-tight">{s.label}</span>
                                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{s.hint}</span>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </PopoverContent>
                        </Popover>

                        {/* Send — pinned to the right so it's always visible */}
                        <div className="flex items-center gap-2 ml-auto">
                          {/* Generate / send */}
                          <button
                            type="button"
                            onClick={() => generate(prompt)}
                            disabled={generating || !prompt.trim()}
                            aria-label={generating ? "Summoning" : "Generate design"}
                            title={generating ? "Summoning…" : "Generate"}
                            className="w-9 h-9 aspect-square rounded-full bg-gradient-to-r from-accent to-accent/80 text-accent-foreground shadow-glow-ember hover:scale-105 active:scale-95 transition-all flex items-center justify-center shrink-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100"
                          >
                            {generating ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Send className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                    <input
                      ref={refUploadRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        handleReferenceFiles(e.target.files);
                        e.target.value = "";
                      }}
                    />
                    <input
                      ref={refCameraRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        handleReferenceFiles(e.target.files);
                        e.target.value = "";
                      }}
                    />

                    {/* Custom-style brief — only when "Custom" is selected.
                        Sent to the edge function and improved by Gemini Flash before
                        being injected into the image-generation prompt. */}
                    {style === "custom" && (
                      <div className="mt-2 px-1">
                        <label className="text-[10px] uppercase tracking-wider text-muted-foreground block mb-1">
                          Custom style brief
                        </label>
                        <Textarea
                          value={customStylePrompt}
                          onChange={(e) => setCustomStylePrompt(e.target.value)}
                          placeholder="e.g. risograph print with grainy two-tone fills, muted teal & coral, hand-drawn outlines"
                          rows={2}
                          className="min-h-[56px] max-h-[120px] resize-none bg-background/40 border-border/40 text-sm w-full px-3"
                          disabled={generating}
                        />
                        <p className="text-[10px] text-muted-foreground/70 mt-1">
                          Auto-improved with AI before generating ✨
                        </p>
                      </div>
                    )}

                    </div>
                  </div>

                  {/* Size + Quantity + Add to Cart + Description — flow below the prompt card so canvas pushes them down */}
                  <div className="w-full max-w-2xl mx-auto space-y-4 mt-2">

                  {product.sizes.length > 1 && (
                    <div className="flex flex-col gap-2">
                      <label className="text-xs font-display uppercase tracking-widest text-muted-foreground px-1 text-center">Size</label>
                      <div className="flex justify-between items-center gap-2 bg-background/40 backdrop-blur-sm border border-border/50 rounded-lg px-2 py-1.5">
                        {product.sizes.map((s) => (
                          <button
                            key={s}
                            onClick={() => setSize(s)}
                            className={`min-w-[40px] h-10 px-2 rounded-md font-display text-xs transition-all ${
                              size === s
                                ? "bg-gradient-to-r from-accent to-accent/70 text-accent-foreground shadow-glow-ember"
                                : "text-muted-foreground hover:text-foreground hover:bg-accent/10"
                            }`}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row items-stretch gap-4">
                    <div className="flex items-center justify-between bg-background/40 backdrop-blur-sm border border-border/50 rounded-lg p-1.5 h-[52px] w-full sm:w-[160px] shrink-0">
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

                    <Button variant="ember" size="lg" className="flex-1 h-[52px] text-base py-[10px]" onClick={handleAddToCart}>
                      <ShoppingBag className="w-5 h-5" />
                      Add to Cart
                      <span className="mx-2 opacity-50">|</span>
                      <span className="tabular-nums">€{(product.price * quantity).toFixed(2)}</span>
                    </Button>
                  </div>

                  <div className="glass-card rounded-2xl p-6 md:p-8">
                    <h2 className="font-display text-2xl font-bold mb-3">{product.name}</h2>
                    <p className="text-muted-foreground leading-relaxed">{product.description}</p>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Showcase tagline — only when not customizing */}
        <AnimatePresence mode="wait">
          {!isCustomizing && (
            <motion.section
              key="showcase-info"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="container mx-auto px-4 py-16 text-center"
            >
              <p className="text-muted-foreground max-w-xl mx-auto">
                Pick a product.
              </p>
            </motion.section>
          )}
        </AnimatePresence>

      </main>
      <SketchModal
        open={sketchOpen}
        onClose={() => setSketchOpen(false)}
        onConfirm={(dataUrl) => {
          if (referenceImages.length >= MAX_REFS) {
            toast.error(`You can attach up to ${MAX_REFS} reference images.`);
            return;
          }
          setReferenceImages((prev) => [...prev, dataUrl].slice(0, MAX_REFS));
          toast.success("Sketch attached as reference");
        }}
      />
      {!isFullscreen && <Footer />}
    </div>
  );
};

const BackButtonPortal = ({ show, onClick }: { show: boolean; onClick: () => void }) => {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const { user } = useAuth();
  const { balance } = useCredits();
  useEffect(() => {
    setTarget(document.getElementById("header-left-slot"));
  }, []);
  if (!target) return null;
  return createPortal(
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -10 }}
          className="flex items-center gap-2"
        >
          <button
            onClick={onClick}
            className="h-12 w-12 rounded-full bg-background/30 backdrop-blur-md border border-white/20 text-foreground hover:bg-accent hover:text-accent-foreground hover:border-accent transition-all flex items-center justify-center"
            aria-label="Back to all products"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          {user && balance !== null && (
            <Link
              to="/pricing"
              className="sm:hidden inline-flex items-center gap-1.5 px-3 h-8 rounded-full bg-gradient-to-r from-jinn-ember/20 to-jinn-ember-glow/20 border border-jinn-ember/40 text-jinn-ember-glow hover:scale-105 transition-transform"
              title="Your credits — tap to buy more"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="text-xs font-display font-bold tabular-nums">{balance.toLocaleString()}</span>
            </Link>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    target
  );
};

export default Shop;
