import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Download, RotateCcw, X, Upload, Grid3x3, Move, ZoomIn, ZoomOut, RotateCw, ArrowUp, ArrowDown, ArrowLeft, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type DesignTransform = { x: number; y: number; scale: number; rotation: number };

export const IDENTITY_TRANSFORM: DesignTransform = { x: 0, y: 0, scale: 1, rotation: 0 };

export interface DesignCanvasHandle {
  getDataURL: () => string | null;
}

interface DesignCanvasProps {
  image: string | null;
  aspect?: number;
  outputWidth?: number;
  onComposite?: (dataUrl: string | null) => void;
  onClearDesign?: () => void;
  /** Called when user uploads an image to use directly as the design (e.g. logo) */
  onUploadDesign?: (dataUrl: string) => void;
  /** Design history thumbnails */
  history?: string[];
  /** Currently selected history item url */
  activeHistory?: string | null;
  onSelectHistory?: (url: string) => void;
  downloadName?: string;
  className?: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const DesignCanvas = forwardRef<DesignCanvasHandle, DesignCanvasProps>(function DesignCanvas(
  {
    image,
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
    pointerCount: number;
  } | null>(null);

  const lastTapRef = useRef<number>(0);

  // Snap-to-grid: snaps translation to 1/8 of the canvas, rotation to 15°, scale to 0.1 steps
  const [snapEnabled, setSnapEnabled] = useState(false);
  const snapEnabledRef = useRef(snapEnabled);
  useEffect(() => { snapEnabledRef.current = snapEnabled; }, [snapEnabled]);

  const SNAP_POS = 1 / 8;     // canvas-fraction grid step
  const SNAP_ROT = 15;        // degrees
  const SNAP_SCALE = 0.1;     // multiplicative step
  const snapValue = (v: number, step: number) => Math.round(v / step) * step;
  const applySnap = (t: DesignTransform): DesignTransform => {
    if (!snapEnabledRef.current) return t;
    return {
      x: snapValue(t.x, SNAP_POS),
      y: snapValue(t.y, SNAP_POS),
      rotation: snapValue(t.rotation, SNAP_ROT),
      scale: Math.max(0.2, Math.min(3, snapValue(t.scale, SNAP_SCALE))),
    };
  };

  // Discrete nudges for layer controls
  const NUDGE_POS = 0.05;
  const NUDGE_SCALE = 0.1;
  const NUDGE_ROT = 5;
  const adjust = (delta: Partial<DesignTransform>) => {
    const t = transformRef.current;
    let next: DesignTransform = {
      x: clamp((t.x ?? 0) + (delta.x ?? 0), -0.6, 0.6),
      y: clamp((t.y ?? 0) + (delta.y ?? 0), -0.6, 0.6),
      scale: clamp((t.scale ?? 1) * (delta.scale ?? 1), 0.2, 3),
      rotation: (t.rotation ?? 0) + (delta.rotation ?? 0),
    };
    next = applySnap(next);
    transformRef.current = next;
    requestRender();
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
      try {
        return canvas.toDataURL("image/png");
      } catch {
        return null;
      }
    },
  }));

  useEffect(() => {
    if (!offscreenRef.current) {
      offscreenRef.current = document.createElement("canvas");
    }
    const c = offscreenRef.current;
    c.width = outputWidth;
    c.height = Math.round(outputWidth / aspect);
    scheduleComposite();
  }, [aspect, outputWidth, scheduleComposite]);

  useEffect(() => {
    transformRef.current = { ...IDENTITY_TRANSFORM };
    setTick((t) => t + 1);

    if (!image) {
      imgElRef.current = null;
      scheduleComposite();
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imgElRef.current = img;
      scheduleComposite();
    };
    img.src = image;
  }, [image, scheduleComposite]);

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
    gestureStart.current = {
      transform: { ...transformRef.current },
      ...getCenter(),
      centerX: getCenter().x,
      centerY: getCenter().y,
      distance: getDistance(),
      angle: getAngle(),
      pointerCount: pointers.current.size,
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

    transformRef.current = applySnap(next);
    requestRender();
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) {
      gestureStart.current = null;
    } else {
      beginGesture();
    }
  };

  const onWheel = (e: React.WheelEvent) => {
    if (!image) return;
    e.preventDefault();
    const t = transformRef.current;
    if (e.altKey) {
      transformRef.current = applySnap({ ...t, rotation: t.rotation + (e.deltaY > 0 ? 5 : -5) });
    } else {
      const factor = e.deltaY > 0 ? 0.95 : 1.05;
      transformRef.current = applySnap({ ...t, scale: clamp(t.scale * factor, 0.2, 3) });
    }
    requestRender();
  };

  const reset = () => {
    transformRef.current = { ...IDENTITY_TRANSFORM };
    requestRender();
  };

  const download = () => {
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

  const t = transformRef.current;
  const previewStyle = useMemo<React.CSSProperties>(() => {
    return {
      transform: `translate(-50%, -50%) translate(${t.x * 100}%, ${t.y * 100}%) rotate(${t.rotation}deg) scale(${t.scale})`,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.x, t.y, t.rotation, t.scale]);

  // Hide canvas entirely until there is an image
  if (!image) {
    return (
      <div className={cn("w-full flex flex-col items-center gap-2", className)}>
        <button
          onClick={() => uploadInputRef.current?.click()}
          className="h-9 px-3 rounded-full bg-background/40 hover:bg-primary hover:text-primary-foreground backdrop-blur-md text-foreground transition-all border border-primary/20 flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-display"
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
          onChange={(e) => {
            handleFileChosen(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
    );
  }

  return (
    <div className={cn("w-full flex flex-col items-center gap-2", className)}>
      <div
        ref={stageRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        className="relative w-full max-w-[260px] sm:max-w-[300px] mx-auto rounded-xl overflow-hidden bg-white/95 border-2 border-dashed border-primary/40 shadow-2xl select-none touch-none"
        style={{ aspectRatio: String(aspect) }}
      >
        <div className="absolute top-1.5 left-2 text-[9px] uppercase tracking-[0.25em] text-foreground/40 font-display pointer-events-none z-10">
          Print Area
        </div>

        {/* Snap-to-grid overlay */}
        {snapEnabled && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage:
                "linear-gradient(to right, hsl(var(--primary) / 0.18) 1px, transparent 1px), linear-gradient(to bottom, hsl(var(--primary) / 0.18) 1px, transparent 1px)",
              backgroundSize: "12.5% 12.5%",
            }}
          />
        )}

        <img
          src={image}
          alt="Design"
          draggable={false}
          className="absolute top-1/2 left-1/2 max-w-full max-h-full object-contain pointer-events-none will-change-transform"
          style={previewStyle}
        />

        <button
          onClick={reset}
          aria-label="Reset transform"
          title="Reset (or double-tap)"
          className="absolute top-2 right-2 w-8 h-8 rounded-full bg-background/80 backdrop-blur text-foreground hover:bg-primary hover:text-primary-foreground transition-all flex items-center justify-center shadow-md z-10"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Layer controls — visible nudge / scale / rotate */}
      <div className="flex items-center justify-center gap-3 mt-1">
        {/* Position pad */}
        <div className="grid grid-cols-3 grid-rows-3 gap-0.5">
          <span />
          <button
            onClick={() => adjust({ y: -NUDGE_POS })}
            className="w-7 h-7 rounded-md bg-background/60 hover:bg-primary hover:text-primary-foreground border border-primary/20 flex items-center justify-center transition-all"
            title="Nudge up"
            aria-label="Nudge up"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <span />
          <button
            onClick={() => adjust({ x: -NUDGE_POS })}
            className="w-7 h-7 rounded-md bg-background/60 hover:bg-primary hover:text-primary-foreground border border-primary/20 flex items-center justify-center transition-all"
            title="Nudge left"
            aria-label="Nudge left"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => { transformRef.current = { ...IDENTITY_TRANSFORM }; requestRender(); }}
            className="w-7 h-7 rounded-md bg-background/60 hover:bg-primary hover:text-primary-foreground border border-primary/20 flex items-center justify-center transition-all"
            title="Center"
            aria-label="Center"
          >
            <Move className="w-3 h-3" />
          </button>
          <button
            onClick={() => adjust({ x: NUDGE_POS })}
            className="w-7 h-7 rounded-md bg-background/60 hover:bg-primary hover:text-primary-foreground border border-primary/20 flex items-center justify-center transition-all"
            title="Nudge right"
            aria-label="Nudge right"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <span />
          <button
            onClick={() => adjust({ y: NUDGE_POS })}
            className="w-7 h-7 rounded-md bg-background/60 hover:bg-primary hover:text-primary-foreground border border-primary/20 flex items-center justify-center transition-all"
            title="Nudge down"
            aria-label="Nudge down"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <span />
        </div>

        {/* Scale + rotate stack */}
        <div className="flex flex-col gap-1">
          <div className="flex gap-1">
            <button
              onClick={() => adjust({ scale: 1 + NUDGE_SCALE })}
              className="w-7 h-7 rounded-md bg-background/60 hover:bg-primary hover:text-primary-foreground border border-primary/20 flex items-center justify-center transition-all"
              title="Scale up"
              aria-label="Scale up"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => adjust({ scale: 1 - NUDGE_SCALE })}
              className="w-7 h-7 rounded-md bg-background/60 hover:bg-primary hover:text-primary-foreground border border-primary/20 flex items-center justify-center transition-all"
              title="Scale down"
              aria-label="Scale down"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex gap-1">
            <button
              onClick={() => adjust({ rotation: -NUDGE_ROT })}
              className="w-7 h-7 rounded-md bg-background/60 hover:bg-primary hover:text-primary-foreground border border-primary/20 flex items-center justify-center transition-all"
              title="Rotate left"
              aria-label="Rotate left"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => adjust({ rotation: NUDGE_ROT })}
              className="w-7 h-7 rounded-md bg-background/60 hover:bg-primary hover:text-primary-foreground border border-primary/20 flex items-center justify-center transition-all"
              title="Rotate right"
              aria-label="Rotate right"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Snap-to-grid toggle */}
        <button
          onClick={() => {
            setSnapEnabled((v) => {
              const next = !v;
              snapEnabledRef.current = next;
              // Re-apply snap to current transform when enabling
              if (next) {
                transformRef.current = applySnap(transformRef.current);
                requestRender();
              }
              return next;
            });
          }}
          className={cn(
            "h-7 px-2 rounded-md border flex items-center gap-1 text-[10px] uppercase tracking-wider transition-all",
            snapEnabled
              ? "bg-primary text-primary-foreground border-primary shadow-glow-violet"
              : "bg-background/60 text-foreground border-primary/20 hover:bg-primary/10",
          )}
          title="Snap to grid"
          aria-pressed={snapEnabled}
        >
          <Grid3x3 className="w-3.5 h-3.5" />
          Snap
        </button>
      </div>

      {/* History carousel */}
      {history.length > 1 && (
        <div className="w-full max-w-[300px] mx-auto overflow-x-auto scrollbar-none">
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
                      ? "border-primary shadow-glow-violet scale-105"
                      : "border-white/20 opacity-70 hover:opacity-100 hover:border-primary/60",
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
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => uploadInputRef.current?.click()}
          className="h-9 px-3 rounded-full bg-background/40 hover:bg-primary hover:text-primary-foreground backdrop-blur-md text-foreground transition-all border border-primary/20 flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-display"
          title="Upload your own design"
        >
          <Upload className="w-3.5 h-3.5" />
          Upload image
        </button>

        <button
          onClick={download}
          className="h-9 w-9 rounded-full bg-background/40 hover:bg-primary hover:text-primary-foreground backdrop-blur-md text-foreground transition-all border border-primary/20 flex items-center justify-center"
          title="Download design"
          aria-label="Download design"
        >
          <Download className="w-4 h-4" />
        </button>

        {onClearDesign && (
          <button
            onClick={onClearDesign}
            className="h-9 w-9 rounded-full bg-background/40 hover:bg-destructive hover:text-destructive-foreground backdrop-blur-md text-foreground transition-all border border-primary/20 flex items-center justify-center"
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
        onChange={(e) => {
          handleFileChosen(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
});

export default DesignCanvas;
