import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Eraser, Pencil, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const COLORS = ["#111111", "#8e8e93", "#ff3b30", "#ff9500", "#ffcc00", "#34c759", "#007aff"];

type Tool = "pen" | "eraser";

interface SketchModalProps {
  open: boolean;
  onClose: () => void;
  /** Called with a JPEG data URL of the finished sketch (white background). */
  onConfirm: (dataUrl: string) => void;
}

/**
 * Freehand sketch pad. The result is handed back as a flat white-background
 * image so it can be attached as a reference image for image models that
 * accept visual input (currently GPT Image 2.5).
 */
const SketchModal = ({ open, onClose, onConfirm }: SketchModalProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const lastRef = useRef<{ x: number; y: number } | null>(null);
  // Snapshots for undo (data URLs of the canvas before each stroke)
  const undoStackRef = useRef<string[]>([]);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState(COLORS[0]);
  const [hasStrokes, setHasStrokes] = useState(false);
  const [undoCount, setUndoCount] = useState(0);

  const SIZE = 1024;

  const fillWhite = (ctx: CanvasRenderingContext2D) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, SIZE, SIZE);
  };

  // Reset the pad every time it opens
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    fillWhite(ctx);
    undoStackRef.current = [];
    setUndoCount(0);
    setHasStrokes(false);
    setTool("pen");
  }, [open]);

  // Keep the page behind the full-screen drawing surface still on touch devices.
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const pointFromEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * SIZE,
      y: ((e.clientY - rect.top) / rect.height) * SIZE,
    };
  };

  const strokeStyleFor = (ctx: CanvasRenderingContext2D) => {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (tool === "eraser") {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 56;
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = 18;
    }
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    // snapshot for undo (cap the stack to keep memory sane)
    undoStackRef.current.push(canvas.toDataURL("image/png"));
    if (undoStackRef.current.length > 25) undoStackRef.current.shift();
    setUndoCount(undoStackRef.current.length);
    drawingRef.current = true;
    const p = pointFromEvent(e);
    if (!p) return;
    lastRef.current = p;
    strokeStyleFor(ctx);
    // dot for a single tap
    ctx.beginPath();
    ctx.arc(p.x, p.y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fillStyle = tool === "eraser" ? "#ffffff" : color;
    ctx.fill();
    setHasStrokes(true);
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    const last = lastRef.current;
    if (!ctx || !last) return;
    const p = pointFromEvent(e);
    if (!p) return;
    strokeStyleFor(ctx);
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    lastRef.current = p;
  };

  const handleUp = () => {
    drawingRef.current = false;
    lastRef.current = null;
  };

  const undo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const prev = undoStackRef.current.pop();
    if (!canvas || !ctx || !prev) return;
    setUndoCount(undoStackRef.current.length);
    const img = new Image();
    img.onload = () => {
      fillWhite(ctx);
      ctx.drawImage(img, 0, 0, SIZE, SIZE);
    };
    img.src = prev;
    if (undoStackRef.current.length === 0) setHasStrokes(false);
  };

  const confirm = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    onConfirm(canvas.toDataURL("image/jpeg", 0.9));
    onClose();
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-background/80 backdrop-blur-md p-2.5 sm:p-5"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="sketch-title"
            aria-describedby="sketch-help"
            className="relative flex max-h-[calc(100dvh-1.25rem)] w-full max-w-[560px] flex-col overflow-hidden rounded-lg border border-accent/20 bg-card p-3 shadow-2xl sm:max-h-[calc(100dvh-2.5rem)] sm:p-5"
          >
            {/* Top bar */}
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={onClose}
                aria-label="Close sketch pad"
                className="h-10 w-10 shrink-0 bg-background/60 sm:h-11 sm:w-11"
              >
                <X className="w-5 h-5" />
              </Button>

              <div className="flex items-center gap-1 rounded-full border border-border/50 bg-background/60 p-1" aria-label="Drawing tool">
                {(["pen", "eraser"] as Tool[]).map((t) => (
                  <Button
                    key={t}
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setTool(t)}
                    aria-label={t === "pen" ? "Draw" : "Erase"}
                    title={t === "pen" ? "Draw" : "Erase"}
                    aria-pressed={tool === t}
                    className={`h-8 w-8 sm:h-9 sm:w-9 ${
                      tool === t ? "bg-accent text-accent-foreground shadow-glow-ember" : "text-foreground/80 hover:bg-accent/10"
                    }`}
                  >
                    {t === "pen" ? <Pencil className="w-4 h-4" /> : <Eraser className="w-4 h-4" />}
                  </Button>
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={undo}
                disabled={undoCount === 0}
                aria-label="Undo"
                title="Undo"
                className="h-10 w-10 shrink-0 bg-background/60 sm:h-11 sm:w-11"
              >
                <Undo2 className="w-5 h-5" />
              </Button>
            </div>

            <div className="mt-2 text-center sm:mt-3">
              <h2 id="sketch-title" className="font-display text-sm font-semibold text-foreground sm:text-base">Sketch your wish</h2>
              <p id="sketch-help" className="mt-0.5 text-xs text-muted-foreground">Draw what you want the AI to create.</p>
            </div>

            {/* Canvas */}
            <div className="mx-auto mt-3 aspect-square w-full max-w-[min(100%,calc(100dvh-12rem))] min-h-0 overflow-hidden rounded-md border border-border/50 bg-white sm:mt-4 sm:max-w-[min(100%,calc(100dvh-15rem))]">
              <canvas
                ref={canvasRef}
                onPointerDown={handleDown}
                onPointerMove={handleMove}
                onPointerUp={handleUp}
                onPointerCancel={handleUp}
                onPointerLeave={handleUp}
                className="block aspect-square h-full w-full touch-none cursor-crosshair"
              />
            </div>

            {/* Colors + confirm */}
            <div className="mt-3 flex items-center gap-2 sm:mt-4">
              <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-1 no-scrollbar sm:gap-2">
                <label
                  className="relative h-7 w-7 shrink-0 cursor-pointer overflow-hidden rounded-full border-2 border-foreground/70 shadow-md sm:h-8 sm:w-8"
                  style={{ background: "conic-gradient(#ff3b30,#ffcc00,#34c759,#007aff,#af52de,#ff3b30)" }}
                  title="Custom color"
                >
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => {
                      setColor(e.target.value);
                      setTool("pen");
                    }}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                    aria-label="Pick a custom color"
                  />
                </label>
                {COLORS.map((c) => (
                  <Button
                    key={c}
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setColor(c);
                      setTool("pen");
                    }}
                    aria-label={`Color ${c}`}
                    aria-pressed={color === c && tool === "pen"}
                    className={`h-7 w-7 shrink-0 rounded-full border border-border/60 p-0 transition-transform hover:scale-110 sm:h-8 sm:w-8 ${
                      color === c && tool === "pen" ? "ring-2 ring-primary ring-offset-2 ring-offset-card scale-110" : ""
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>

              <Button
                type="button"
                variant="ember"
                size="icon"
                onClick={confirm}
                disabled={!hasStrokes}
                aria-label="Use this sketch"
                title="Use this sketch"
                className="h-12 w-12 shrink-0 sm:h-14 sm:w-14"
              >
                <Check className="w-6 h-6" />
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

export default SketchModal;
