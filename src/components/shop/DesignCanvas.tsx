import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Download, RotateCcw, X, Upload, Magnet, Eye, Scissors, ChevronDown, Loader2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type DesignTransform = { x: number; y: number; scale: number; rotation: number };

export const IDENTITY_TRANSFORM: DesignTransform = { x: 0, y: 0, scale: 1, rotation: 0 };

export interface DesignCanvasHandle {
  getDataURL: () => string | null;
}

interface BgRemoverOption { id: string; label: string; hint?: string }

interface DesignCanvasProps {
  image: string | null;
  /** Optional pre-background-removal version of `image`. When provided, a toggle is shown to preview it. */
  originalImage?: string | null;
  aspect?: number;
  outputWidth?: number;
  onComposite?: (dataUrl: string | null) => void;
  onClearDesign?: () => void;
  onUploadDesign?: (dataUrl: string) => void;
  history?: string[];
  activeHistory?: string | null;
  onSelectHistory?: (url: string) => void;
  downloadName?: string;
  className?: string;
  /** Background remover picker — re-runs cutout on the current image. */
  bgRemovers?: ReadonlyArray<BgRemoverOption>;
  bgRemover?: string;
  onChangeBgRemover?: (id: any) => void;
  bgRemoverDisabled?: boolean;
  bgRemoverBusy?: boolean;
  /** True while a wish is being conjured — used to trigger the blue reveal when the result lands. */
  generating?: boolean;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// Snap thresholds (in canvas-fraction or degrees)
const SNAP_POS_THRESHOLD = 0.025;   // ~2.5% from a guide
const SNAP_ROT_THRESHOLD = 4;       // degrees
const SNAP_SCALE_THRESHOLD = 0.04;
const POS_GUIDES = [-0.5, -0.25, 0, 0.25, 0.5];
const ROT_GUIDES = [-180, -135, -90, -45, 0, 45, 90, 135, 180];
const SCALE_GUIDES = [0.5, 1, 1.5, 2];

const snapTo = (v: number, guides: number[], threshold: number) => {
  for (const g of guides) {
    if (Math.abs(v - g) < threshold) return { value: g, hit: true };
  }
  return { value: v, hit: false };
};

const DesignCanvas = forwardRef<DesignCanvasHandle, DesignCanvasProps>(function DesignCanvas(
  {
    image,
    originalImage = null,
    aspect = 1,
    outputWidth = 1024,
    onComposite,
    onClearDesign,
    onUploadDesign,
    history = [],
    activeHistory,
    onSelectHistory,
    downloadName = "design.png",
    className,
    bgRemovers,
    bgRemover,
    onChangeBgRemover,
    bgRemoverDisabled = false,
    bgRemoverBusy = false,
    generating = false,
  },
  ref,

) {
  const stageRef = useRef<HTMLDivElement>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const imgElRef = useRef<HTMLImageElement | null>(null);

  const transformRef = useRef<DesignTransform>({ ...IDENTITY_TRANSFORM });
  const [, setTick] = useState(0);
  const rafRef = useRef<number | null>(null);
  const compositeRafRef = useRef<number | null>(null);

  const pointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureStart = useRef<{
    transform: DesignTransform;
    centerX: number;
    centerY: number;
    distance: number;
    angle: number;
  } | null>(null);
  const lastTapRef = useRef<number>(0);

  // Snap state (Instagram story style — always-on subtle snap with visible guides)
  const [snapEnabled, setSnapEnabled] = useState(true);
  // Toggle to peek at the pre-background-removal version of the image
  const [showOriginal, setShowOriginal] = useState(false);
  const [bgRemoverOpen, setBgRemoverOpen] = useState(false);
  const hasOriginal = !!originalImage && originalImage !== image;
  const displayedImage = showOriginal && hasOriginal ? originalImage! : image;
  const snapEnabledRef = useRef(snapEnabled);
  useEffect(() => { snapEnabledRef.current = snapEnabled; }, [snapEnabled]);

  // Blue circular reveal when a freshly conjured design lands in the print area
  const [revealKey, setRevealKey] = useState(0);
  const [revealing, setRevealing] = useState(false);
  const wasGeneratingRef = useRef(generating);
  useEffect(() => {
    if (wasGeneratingRef.current && !generating && image) {
      setRevealKey((k) => k + 1);
      setRevealing(true);
      const id = window.setTimeout(() => setRevealing(false), 1350);
      wasGeneratingRef.current = generating;
      return () => window.clearTimeout(id);
    }
    wasGeneratingRef.current = generating;
  }, [generating, image]);
  const showReveal = revealing && !showOriginal;


  // Active guides currently being hit (for visual feedback)
  const [activeGuides, setActiveGuides] = useState<{
    vx: number | null; hy: number | null; rot: boolean; scale: boolean;
  }>({ vx: null, hy: null, rot: false, scale: false });
  const guideTimeoutRef = useRef<number | null>(null);

  const flashGuides = (g: typeof activeGuides) => {
    setActiveGuides(g);
    if (guideTimeoutRef.current) window.clearTimeout(guideTimeoutRef.current);
    guideTimeoutRef.current = window.setTimeout(() => {
      setActiveGuides({ vx: null, hy: null, rot: false, scale: false });
    }, 400);
  };

  const applySnap = (t: DesignTransform, interactive = false): DesignTransform => {
    if (!snapEnabledRef.current) return t;
    const sx = snapTo(t.x, POS_GUIDES, SNAP_POS_THRESHOLD);
    const sy = snapTo(t.y, POS_GUIDES, SNAP_POS_THRESHOLD);
    const sr = snapTo(t.rotation, ROT_GUIDES, SNAP_ROT_THRESHOLD);
    const ss = snapTo(t.scale, SCALE_GUIDES, SNAP_SCALE_THRESHOLD);
    if (interactive && (sx.hit || sy.hit || sr.hit || ss.hit)) {
      flashGuides({
        vx: sx.hit ? sx.value : null,
        hy: sy.hit ? sy.value : null,
        rot: sr.hit,
        scale: ss.hit,
      });
    }
    return { x: sx.value, y: sy.value, rotation: sr.value, scale: ss.value };
  };

  const requestRender = useCallback(() => {
    if (rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      setTick((t) => t + 1);
      scheduleComposite();
    });
  }, []);

  const scheduleComposite = useCallback(() => {
    if (compositeRafRef.current != null) return;
    compositeRafRef.current = requestAnimationFrame(() => {
      compositeRafRef.current = null;
      const canvas = offscreenRef.current;
      const img = imgElRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!img || !image) {
        onComposite?.(null);
        return;
      }
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const t = transformRef.current;

      const iw = img.naturalWidth || 1;
      const ih = img.naturalHeight || 1;
      const fit = Math.min(canvas.width / iw, canvas.height / ih);
      const baseW = iw * fit;
      const baseH = ih * fit;

      ctx.save();
      ctx.translate(cx + t.x * canvas.width, cy + t.y * canvas.height);
      ctx.rotate((t.rotation * Math.PI) / 180);
      ctx.scale(t.scale, t.scale);
      ctx.drawImage(img, -baseW / 2, -baseH / 2, baseW, baseH);
      ctx.restore();

      try {
        const url = canvas.toDataURL("image/png");
        onComposite?.(url);
      } catch {
        /* tainted */
      }
    });
  }, [image, onComposite]);

  useImperativeHandle(ref, () => ({
    getDataURL: () => {
      const canvas = offscreenRef.current;
      if (!canvas) return null;
      try { return canvas.toDataURL("image/png"); } catch { return null; }
    },
  }));

  useEffect(() => {
    if (!offscreenRef.current) offscreenRef.current = document.createElement("canvas");
    const c = offscreenRef.current;
    c.width = outputWidth;
    c.height = Math.round(outputWidth / aspect);
    scheduleComposite();
  }, [aspect, outputWidth, scheduleComposite]);

  const [imgDims, setImgDims] = useState<{ w: number; h: number } | null>(null);

  // Reset transform when the underlying design changes (not when toggling original/bg)
  useEffect(() => {
    transformRef.current = { ...IDENTITY_TRANSFORM };
    setTick((t) => t + 1);
  }, [image]);

  // Load whichever variant is currently displayed (with or without background)
  useEffect(() => {
    if (!displayedImage) {
      imgElRef.current = null;
      setImgDims(null);
      scheduleComposite();
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imgElRef.current = img;
      setImgDims({ w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
      scheduleComposite();
    };
    img.src = displayedImage;
  }, [displayedImage, scheduleComposite]);

  const getCenter = () => {
    const pts = Array.from(pointers.current.values());
    if (pts.length === 0) return { x: 0, y: 0 };
    const sx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
    const sy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    return { x: sx, y: sy };
  };
  const getDistance = () => {
    const pts = Array.from(pointers.current.values());
    if (pts.length < 2) return 0;
    const [a, b] = pts;
    return Math.hypot(b.x - a.x, b.y - a.y);
  };
  const getAngle = () => {
    const pts = Array.from(pointers.current.values());
    if (pts.length < 2) return 0;
    const [a, b] = pts;
    return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  };

  const beginGesture = () => {
    const c = getCenter();
    gestureStart.current = {
      transform: { ...transformRef.current },
      centerX: c.x,
      centerY: c.y,
      distance: getDistance(),
      angle: getAngle(),
    };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!image) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.current.size === 1) {
      const now = performance.now();
      if (now - lastTapRef.current < 300) {
        transformRef.current = { ...IDENTITY_TRANSFORM };
        requestRender();
        lastTapRef.current = 0;
      } else {
        lastTapRef.current = now;
      }
    }
    beginGesture();
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!image) return;
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const stage = stageRef.current;
    const start = gestureStart.current;
    if (!stage || !start) return;
    const rect = stage.getBoundingClientRect();

    const center = getCenter();
    const dx = (center.x - start.centerX) / rect.width;
    const dy = (center.y - start.centerY) / rect.height;

    const next: DesignTransform = { ...start.transform };
    if (pointers.current.size >= 2) {
      const dist = getDistance();
      const ang = getAngle();
      if (start.distance > 0) {
        next.scale = clamp(start.transform.scale * (dist / start.distance), 0.2, 3);
      }
      next.rotation = start.transform.rotation + (ang - start.angle);
    }
    next.x = clamp(start.transform.x + dx, -0.6, 0.6);
    next.y = clamp(start.transform.y + dy, -0.6, 0.6);

    transformRef.current = applySnap(next, true);
    requestRender();
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) gestureStart.current = null;
    else beginGesture();
  };

  const onWheel = (e: React.WheelEvent) => {
    if (!image) return;
    e.preventDefault();
    const t = transformRef.current;
    if (e.altKey) {
      transformRef.current = applySnap({ ...t, rotation: t.rotation + (e.deltaY > 0 ? 5 : -5) }, true);
    } else {
      const factor = e.deltaY > 0 ? 0.95 : 1.05;
      transformRef.current = applySnap({ ...t, scale: clamp(t.scale * factor, 0.2, 3) }, true);
    }
    requestRender();
  };

  const reset = () => {
    transformRef.current = { ...IDENTITY_TRANSFORM };
    requestRender();
  };

  // Handle (corner) drag → resize (scale from opposite corner) + rotate
  const handleStartRef = useRef<{
    startTransform: DesignTransform;
    centerClient: { x: number; y: number };
    startVec: { x: number; y: number };
    startDist: number;
    startAngle: number;
  } | null>(null);

  const onHandlePointerDown = (e: React.PointerEvent) => {
    if (!image) return;
    e.stopPropagation();
    e.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const rect = stage.getBoundingClientRect();
    const t = transformRef.current;
    const cx = rect.left + rect.width / 2 + t.x * rect.width;
    const cy = rect.top + rect.height / 2 + t.y * rect.height;
    const vx = e.clientX - cx;
    const vy = e.clientY - cy;
    handleStartRef.current = {
      startTransform: { ...t },
      centerClient: { x: cx, y: cy },
      startVec: { x: vx, y: vy },
      startDist: Math.hypot(vx, vy) || 1,
      startAngle: (Math.atan2(vy, vx) * 180) / Math.PI,
    };
  };

  const onHandlePointerMove = (e: React.PointerEvent) => {
    const s = handleStartRef.current;
    if (!s) return;
    e.stopPropagation();
    const vx = e.clientX - s.centerClient.x;
    const vy = e.clientY - s.centerClient.y;
    const dist = Math.hypot(vx, vy) || 1;
    const ang = (Math.atan2(vy, vx) * 180) / Math.PI;
    const next: DesignTransform = {
      ...s.startTransform,
      scale: clamp(s.startTransform.scale * (dist / s.startDist), 0.2, 3),
      rotation: s.startTransform.rotation + (ang - s.startAngle),
    };
    transformRef.current = applySnap(next, true);
    requestRender();
  };

  const onHandlePointerUp = (e: React.PointerEvent) => {
    if (handleStartRef.current) {
      e.stopPropagation();
      handleStartRef.current = null;
    }
  };

  const download = async () => {
    // When toggled to original (with background), download that raw image directly
    if (showOriginal && hasOriginal && originalImage) {
      try {
        const res = await fetch(originalImage);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = downloadName.replace(/\.png$/i, "-original.png");
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        return;
      } catch {
        /* fall through to canvas download */
      }
    }
    const canvas = offscreenRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = downloadName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }, "image/png");
  };

  const uploadInputRef = useRef<HTMLInputElement>(null);
  const handleFileChosen = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === "string") onUploadDesign?.(result);
    };
    reader.readAsDataURL(file);
  };

  // Slider widget value-setters
  const setT = (patch: Partial<DesignTransform>, interactive = true) => {
    const t = transformRef.current;
    let next: DesignTransform = {
      x: clamp(patch.x ?? t.x, -0.6, 0.6),
      y: clamp(patch.y ?? t.y, -0.6, 0.6),
      scale: clamp(patch.scale ?? t.scale, 0.2, 3),
      rotation: patch.rotation ?? t.rotation,
    };
    next = applySnap(next, interactive);
    transformRef.current = next;
    requestRender();
  };

  const t = transformRef.current;
  const previewStyle = useMemo<React.CSSProperties>(() => ({
    transform: `translate(-50%, -50%) translate(${t.x * 100}%, ${t.y * 100}%) rotate(${t.rotation}deg) scale(${t.scale})`,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [t.x, t.y, t.rotation, t.scale]);

  if (!image) {
    return (
      <div className={cn("w-full flex flex-col items-center gap-2", className)}>
        <button
          onClick={() => uploadInputRef.current?.click()}
          className="h-9 px-3 rounded-full bg-background/40 hover:bg-accent hover:text-accent-foreground backdrop-blur-md text-foreground transition-all border border-accent/30 flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-display"
          title="Upload your own design"
        >
          <Upload className="w-3.5 h-3.5" />
          Upload image
        </button>
        <input
          ref={uploadInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => { handleFileChosen(e.target.files?.[0]); e.target.value = ""; }}
        />
      </div>
    );
  }

  // Convert active vertical guide (-0.5..0.5) to canvas % position
  const guideLeft = activeGuides.vx !== null ? `${50 + activeGuides.vx * 100}%` : null;
  const guideTop = activeGuides.hy !== null ? `${50 + activeGuides.hy * 100}%` : null;

  return (
    <div className={cn("w-full flex flex-col items-center gap-2", className)}>
      <div
        ref={stageRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        className="relative w-full mx-auto rounded-xl overflow-hidden border-2 border-dashed border-accent/40 shadow-2xl select-none touch-none backdrop-blur-sm"
        style={{ aspectRatio: String(aspect), background: "transparent" }}
      >
        <div className="absolute top-1.5 left-2 text-[9px] uppercase tracking-[0.25em] text-accent/70 font-display pointer-events-none z-10">
          Print Area
        </div>

        <img
          key={showReveal ? `reveal-${revealKey}` : "design"}
          src={displayedImage ?? undefined}
          alt="Design"
          draggable={false}
          className={cn(
            "absolute top-1/2 left-1/2 max-w-full max-h-full object-contain pointer-events-none will-change-transform",
            showReveal && "jinn-reveal",
          )}
          style={previewStyle}
        />

        {showReveal && (
          <img
            key={`reveal-ring-${revealKey}`}
            src={displayedImage ?? undefined}
            alt=""
            aria-hidden
            draggable={false}
            className="absolute top-1/2 left-1/2 max-w-full max-h-full object-contain pointer-events-none will-change-transform jinn-reveal-ring z-10"
            style={previewStyle}
          />
        )}


        {/* Instagram-story-style snap guides */}
        {guideLeft && (
          <div
            className="absolute top-0 bottom-0 pointer-events-none z-20"
            style={{
              left: guideLeft,
              width: "1px",
              background: "hsl(var(--accent))",
              boxShadow: "0 0 8px hsl(var(--accent) / 0.9)",
              transform: "translateX(-0.5px)",
            }}
          />
        )}
        {guideTop && (
          <div
            className="absolute left-0 right-0 pointer-events-none z-20"
            style={{
              top: guideTop,
              height: "1px",
              background: "hsl(var(--accent))",
              boxShadow: "0 0 8px hsl(var(--accent) / 0.9)",
              transform: "translateY(-0.5px)",
            }}
          />
        )}
        {(activeGuides.rot || activeGuides.scale) && (
          <div className="absolute top-2 right-10 px-1.5 py-0.5 rounded bg-accent text-accent-foreground text-[8px] uppercase tracking-wider font-display pointer-events-none z-20 shadow-lg">
            {activeGuides.rot ? `${Math.round(t.rotation)}°` : `${t.scale.toFixed(1)}×`}
          </div>
        )}

        {/* Selection bounding box with corner handles */}
        {imgDims && (() => {
          // Compute the image's rendered base size in % of the stage (object-contain inside max-w/max-h-full).
          // Stage box has aspect=`aspect`; image natural ratio = imgDims.w/imgDims.h.
          // object-contain → fit one axis fully (100%) and shrink the other.
          const imgRatio = imgDims.w / imgDims.h;
          const stageRatio = aspect;
          // wPct, hPct of stage occupied by base (unscaled) image
          let wPct = 100, hPct = 100;
          if (imgRatio > stageRatio) {
            // image wider → width fills, height shrinks
            hPct = (stageRatio / imgRatio) * 100;
          } else {
            wPct = (imgRatio / stageRatio) * 100;
          }
          const boxStyle: React.CSSProperties = {
            width: `${wPct}%`,
            height: `${hPct}%`,
            transform: `translate(-50%, -50%) translate(${t.x * 100}%, ${t.y * 100}%) rotate(${t.rotation}deg) scale(${t.scale})`,
          };
          const dot =
            "absolute w-3.5 h-3.5 rounded-full bg-[hsl(190_95%_60%)] border-2 border-white shadow-lg pointer-events-auto cursor-grab active:cursor-grabbing touch-none";
          return (
            <div
              className="absolute top-1/2 left-1/2 pointer-events-none z-30 will-change-transform"
              style={boxStyle}
            >
              {/* dashed outline */}
              <div
                className="absolute inset-0 border border-dashed pointer-events-none"
                style={{ borderColor: "hsl(190 95% 60%)" }}
              />
              {/* corner resize/rotate handles */}
              <div
                className={cn(dot, "-top-1.5 -left-1.5")}
                onPointerDown={onHandlePointerDown}
                onPointerMove={onHandlePointerMove}
                onPointerUp={onHandlePointerUp}
                onPointerCancel={onHandlePointerUp}
                aria-label="Resize / rotate"
              />
              <div
                className={cn(dot, "-bottom-1.5 -left-1.5")}
                onPointerDown={onHandlePointerDown}
                onPointerMove={onHandlePointerMove}
                onPointerUp={onHandlePointerUp}
                onPointerCancel={onHandlePointerUp}
                aria-label="Resize / rotate"
              />
              <div
                className={cn(dot, "-bottom-1.5 -right-1.5")}
                onPointerDown={onHandlePointerDown}
                onPointerMove={onHandlePointerMove}
                onPointerUp={onHandlePointerUp}
                onPointerCancel={onHandlePointerUp}
                aria-label="Resize / rotate"
              />
              {/* top-right: delete */}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onClearDesign?.();
                }}
                aria-label="Remove design"
                title="Remove design"
                className="absolute -top-3 -right-3 w-6 h-6 rounded-full bg-destructive text-destructive-foreground border-2 border-white shadow-lg flex items-center justify-center pointer-events-auto hover:scale-110 transition-transform"
                style={{ transform: `scale(${1 / Math.max(0.5, t.scale)})`, transformOrigin: "center" }}
              >
                <X className="w-3 h-3" strokeWidth={3} />
              </button>
            </div>
          );
        })()}

        <button
          onClick={reset}
          aria-label="Reset transform"
          title="Reset (or double-tap)"
          className="absolute bottom-2 left-2 w-8 h-8 rounded-full bg-background/80 backdrop-blur text-foreground hover:bg-accent hover:text-accent-foreground transition-all flex items-center justify-center shadow-md z-30"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>

        {/* Toggle: preview the original image (before background removal) */}
        {hasOriginal && (
          <button
            onClick={() => setShowOriginal((v) => !v)}
            aria-label="Toggle original (with background)"
            aria-pressed={showOriginal}
            title={showOriginal ? "Showing original — click to hide background" : "Show original (with background)"}
            className={cn(
              "absolute top-2 left-2 h-8 px-2 rounded-full backdrop-blur flex items-center gap-1 text-[9px] uppercase tracking-wider font-display transition-all shadow-md z-30",
              showOriginal
                ? "bg-accent text-accent-foreground shadow-[0_0_12px_hsl(var(--accent)/0.6)]"
                : "bg-background/80 text-foreground hover:bg-accent hover:text-accent-foreground",
            )}
          >
            <Eye className="w-3.5 h-3.5" />
            {showOriginal ? "Original" : "BG"}
          </button>
        )}

        {/* Snap toggle — Instagram-story style pill in bottom corner of canvas */}
        <button
          onClick={() => setSnapEnabled((v) => !v)}
          className={cn(
            "absolute bottom-2 right-2 h-7 px-2 rounded-full backdrop-blur-md flex items-center gap-1 text-[9px] uppercase tracking-wider font-display transition-all z-30",
            snapEnabled
              ? "bg-accent text-accent-foreground shadow-[0_0_12px_hsl(var(--accent)/0.6)]"
              : "bg-background/60 text-foreground/70 border border-foreground/20",
          )}
          title="Snap to guides"
          aria-pressed={snapEnabled}
        >
          <Magnet className="w-3 h-3" />
          Snap
        </button>
      </div>

      {/* History carousel */}
      {history.length > 1 && (
        <div className="w-full max-w-full mx-auto overflow-x-auto scrollbar-none">
          <div className="flex gap-2 py-1 px-1 justify-center min-w-min">
            {history.map((url, i) => {
              const active = url === activeHistory;
              return (
                <button
                  key={url + i}
                  onClick={() => onSelectHistory?.(url)}
                  className={cn(
                    "shrink-0 w-12 h-12 rounded-md overflow-hidden border-2 transition-all bg-white/90",
                    active
                      ? "border-accent shadow-[0_0_10px_hsl(var(--accent)/0.6)] scale-105"
                      : "border-white/20 opacity-70 hover:opacity-100 hover:border-accent/60",
                  )}
                  title={`Design ${i + 1}`}
                >
                  <img src={url} alt={`Design ${i + 1}`} className="w-full h-full object-contain" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex items-center gap-1.5 flex-wrap justify-center">
        <button
          onClick={() => uploadInputRef.current?.click()}
          className="h-9 px-3 rounded-full bg-background/40 hover:bg-accent hover:text-accent-foreground backdrop-blur-md text-foreground transition-all border border-accent/30 flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-display"
          title="Upload your own design"
        >
          <Upload className="w-3.5 h-3.5" />
          Upload image
        </button>

        {/* Background remover picker — re-runs cutout on the current image */}
        {bgRemovers && bgRemovers.length > 0 && !bgRemoverDisabled && (
          <Popover open={bgRemoverOpen} onOpenChange={setBgRemoverOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                disabled={bgRemoverBusy}
                title="Background remover — re-run on this image"
                aria-label="Background remover"
                className="h-9 px-3 rounded-full bg-background/40 hover:bg-accent/10 backdrop-blur-md text-foreground transition-all border border-accent/30 flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-display disabled:opacity-50"
              >
                {bgRemoverBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                ) : (
                  <Scissors className="w-3.5 h-3.5 text-accent" />
                )}
                <span className="truncate max-w-[110px]">
                  {bgRemovers.find((r) => r.id === bgRemover)?.label ?? "BG remover"}
                </span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="center" className="w-72 p-1.5 bg-background/95 backdrop-blur border-accent/20">
              <div className="px-2 pt-1.5 pb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                Re-run background remover
              </div>
              <div className="flex flex-col gap-0.5">
                {bgRemovers.map((r) => {
                  const active = bgRemover === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => { onChangeBgRemover?.(r.id); setBgRemoverOpen(false); }}
                      disabled={bgRemoverBusy}
                      className={cn(
                        "flex items-center justify-between gap-2 px-3 py-2 rounded-md text-sm transition-colors text-left disabled:opacity-50",
                        active ? "bg-accent/15 text-foreground" : "hover:bg-accent/10 text-foreground/90",
                      )}
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="text-sm leading-tight">{r.label}</span>
                        {r.hint && (
                          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{r.hint}</span>
                        )}
                      </div>
                      {active && <span className="text-[9px] text-accent uppercase">Active</span>}
                    </button>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>
        )}

        <button
          onClick={download}
          className="h-9 w-9 rounded-full bg-background/40 hover:bg-accent hover:text-accent-foreground backdrop-blur-md text-foreground transition-all border border-accent/30 flex items-center justify-center"
          title="Download design"
          aria-label="Download design"
        >
          <Download className="w-4 h-4" />
        </button>

        {onClearDesign && (
          <button
            onClick={onClearDesign}
            className="h-9 w-9 rounded-full bg-background/40 hover:bg-destructive hover:text-destructive-foreground backdrop-blur-md text-foreground transition-all border border-accent/30 flex items-center justify-center"
            title="Clear design"
            aria-label="Clear design"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => { handleFileChosen(e.target.files?.[0]); e.target.value = ""; }}
      />
    </div>
  );
});

DesignCanvas.displayName = "DesignCanvas";

export default DesignCanvas;
