import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Download, RotateCcw, ImagePlus, X, Upload, Camera } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type DesignTransform = { x: number; y: number; scale: number; rotation: number };

export const IDENTITY_TRANSFORM: DesignTransform = { x: 0, y: 0, scale: 1, rotation: 0 };

export interface DesignCanvasHandle {
  /** Returns the composited PNG data URL (transparent background) */
  getDataURL: () => string | null;
}

interface DesignCanvasProps {
  /** Source image URL or data URL */
  image: string | null;
  /** Print area aspect ratio (width / height). e.g. 3/4 for tee back, 1 for cap */
  aspect?: number;
  /** Render width hint for the offscreen composite (height derived from aspect) */
  outputWidth?: number;
  /** Called whenever the composited PNG (data URL) changes */
  onComposite?: (dataUrl: string | null) => void;
  /** Called when user clears the design */
  onClearDesign?: () => void;
  /** Called when user picks/captures a reference image (data URL) */
  onReferenceImage?: (dataUrl: string) => void;
  /** Filename for downloads */
  downloadName?: string;
  className?: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const DesignCanvas = forwardRef<DesignCanvasHandle, DesignCanvasProps>(function DesignCanvas(
  {
    image,
    aspect = 3 / 4,
    outputWidth = 1024,
    onComposite,
    onClearDesign,
    onReferenceImage,
    downloadName = "design.png",
    className,
  },
  ref,
) {
  const stageRef = useRef<HTMLDivElement>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const imgElRef = useRef<HTMLImageElement | null>(null);

  // Live transform held in a ref to keep gesture updates buttery
  const transformRef = useRef<DesignTransform>({ ...IDENTITY_TRANSFORM });
  const [, setTick] = useState(0);
  const rafRef = useRef<number | null>(null);
  const compositeRafRef = useRef<number | null>(null);

  // Pointer tracking for multi-touch
  const pointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureStart = useRef<{
    transform: DesignTransform;
    centerX: number;
    centerY: number;
    distance: number;
    angle: number;
    pointerCount: number;
  } | null>(null);

  // Double tap tracking
  const lastTapRef = useRef<number>(0);

  const requestRender = useCallback(() => {
    if (rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      setTick((t) => t + 1);
      scheduleComposite();
    });
  }, []);

  // Composite to offscreen canvas → emit data URL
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
      // Stage is normalized 0..1 around center; scale into output canvas
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const t = transformRef.current;

      // Image fit: contain into print area at scale=1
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
        /* tainted canvas — ignore */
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

  // Setup offscreen canvas dims when aspect/outputWidth change
  useEffect(() => {
    if (!offscreenRef.current) {
      offscreenRef.current = document.createElement("canvas");
    }
    const c = offscreenRef.current;
    c.width = outputWidth;
    c.height = Math.round(outputWidth / aspect);
    scheduleComposite();
  }, [aspect, outputWidth, scheduleComposite]);

  // Reset transform when image changes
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

  // ------- Gesture handlers -------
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

    // double tap detection on single touch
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

    transformRef.current = next;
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

  // Desktop: wheel = scale, alt+wheel = rotate
  const onWheel = (e: React.WheelEvent) => {
    if (!image) return;
    e.preventDefault();
    const t = transformRef.current;
    if (e.altKey) {
      transformRef.current = { ...t, rotation: t.rotation + (e.deltaY > 0 ? 5 : -5) };
    } else {
      const factor = e.deltaY > 0 ? 0.95 : 1.05;
      transformRef.current = { ...t, scale: clamp(t.scale * factor, 0.2, 3) };
    }
    requestRender();
  };

  // ------- Toolbar actions -------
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
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const handleFileChosen = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      // soft cap; the edge function also rejects
      // toast handled by parent via onReferenceImage path is fine
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === "string") onReferenceImage?.(result);
    };
    reader.readAsDataURL(file);
  };

  // Live preview transform (CSS) — uses the same math as composite for visual parity
  const t = transformRef.current;
  const previewStyle = useMemo<React.CSSProperties>(() => {
    return {
      transform: `translate(-50%, -50%) translate(${t.x * 100}%, ${t.y * 100}%) rotate(${t.rotation}deg) scale(${t.scale})`,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.x, t.y, t.rotation, t.scale]);

  return (
    <div className={cn("w-full flex flex-col items-center gap-2", className)}>
      <div
        ref={stageRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        className="relative w-full max-w-[280px] sm:max-w-[320px] mx-auto rounded-xl overflow-hidden bg-white/95 border-2 border-dashed border-primary/40 shadow-2xl select-none touch-none"
        style={{ aspectRatio: String(aspect) }}
      >
        {/* Print-area label */}
        <div className="absolute top-1.5 left-2 text-[9px] uppercase tracking-[0.25em] text-foreground/40 font-display pointer-events-none">
          Print Area
        </div>

        {image ? (
          <img
            src={image}
            alt="Design"
            draggable={false}
            className="absolute top-1/2 left-1/2 max-w-full max-h-full object-contain pointer-events-none will-change-transform"
            style={previewStyle}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-foreground/30 text-xs uppercase tracking-widest font-display text-center px-4">
            Your design appears here
          </div>
        )}

        {/* Reset corner pill */}
        {image && (
          <button
            onClick={reset}
            aria-label="Reset transform"
            title="Reset (or double-tap)"
            className="absolute top-2 right-2 w-8 h-8 rounded-full bg-background/80 backdrop-blur text-foreground hover:bg-primary hover:text-primary-foreground transition-all flex items-center justify-center shadow-md"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Toolbar */}
      <div className="flex items-center gap-1.5">
        <Popover>
          <PopoverTrigger asChild>
            <button
              className="h-9 px-3 rounded-full bg-background/40 hover:bg-primary hover:text-primary-foreground backdrop-blur-md text-foreground transition-all border border-primary/20 flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-display"
              title="Add image to prompt"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              Add image
            </button>
          </PopoverTrigger>
          <PopoverContent align="center" className="w-44 p-2 bg-background/95 backdrop-blur border-primary/20">
            <div className="flex flex-col gap-1">
              <button
                onClick={() => uploadInputRef.current?.click()}
                className="flex items-center gap-2 px-3 py-2 rounded-md text-sm hover:bg-primary/10 text-foreground transition-colors"
              >
                <Upload className="w-4 h-4" /> Upload image
              </button>
              <button
                onClick={() => cameraInputRef.current?.click()}
                className="flex items-center gap-2 px-3 py-2 rounded-md text-sm hover:bg-primary/10 text-foreground transition-colors"
              >
                <Camera className="w-4 h-4" /> Take picture
              </button>
            </div>
          </PopoverContent>
        </Popover>

        <button
          onClick={download}
          disabled={!image}
          className="h-9 w-9 rounded-full bg-background/40 hover:bg-primary hover:text-primary-foreground backdrop-blur-md text-foreground transition-all border border-primary/20 flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
          title="Download design"
          aria-label="Download design"
        >
          <Download className="w-4 h-4" />
        </button>

        {image && onClearDesign && (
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
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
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
