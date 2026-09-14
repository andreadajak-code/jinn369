import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Eraser, Pencil, Undo2, X } from "lucide-react";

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
    setHasStrokes(false);
    setTool("pen");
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
    const canvas = canvasRef.current!;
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
    drawingRef.current = true;
    const p = pointFromEvent(e);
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
          className="fixed inset-0 z-[120] flex items-center justify-center bg-background/80 backdrop-blur-md p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[560px] rounded-[2rem] bg-card border border-accent/20 shadow-2xl p-4 sm:p-5"
          >
            {/* Top bar */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onClose}
                aria-label="Close sketch pad"
                className="w-11 h-11 rounded-full bg-background/60 border border-border/50 flex items-center justify-center text-foreground hover:bg-accent/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-1 p-1 rounded-full bg-background/60 border border-border/50">
                {(["pen", "eraser"] as Tool[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTool(t)}
                    aria-label={t === "pen" ? "Draw" : "Erase"}
                    title={t === "pen" ? "Draw" : "Erase"}
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                      tool === t ? "bg-accent text-accent-foreground shadow-glow-ember" : "text-foreground/80 hover:bg-accent/10"
                    }`}
                  >
                    {t === "pen" ? <Pencil className="w-4 h-4" /> : <Eraser className="w-4 h-4" />}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={undo}
                disabled={undoStackRef.current.length === 0}
                aria-label="Undo"
                title="Undo"
                className="w-11 h-11 rounded-full bg-background/60 border border-border/50 flex items-center justify-center text-foreground hover:bg-accent/10 transition-colors disabled:opacity-40"
              >
                <Undo2 className="w-5 h-5" />
              </button>
            </div>

            {/* Canvas */}
            <div className="mt-4 rounded-2xl overflow-hidden border border-border/50 bg-white">
              <canvas
                ref={canvasRef}
                onPointerDown={handleDown}
                onPointerMove={handleMove}
                onPointerUp={handleUp}
                onPointerLeave={handleUp}
                className="block w-full aspect-square touch-none cursor-crosshair"
              />
            </div>

            {/* Colors + confirm */}
            <div className="mt-4 flex items-center gap-2">
              <div className="flex items-center gap-2 flex-wrap flex-1">
                <label
                  className="w-8 h-8 rounded-full border-2 border-white/70 shadow-md cursor-pointer relative overflow-hidden"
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
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setColor(c);
                      setTool("pen");
                    }}
                    aria-label={`Color ${c}`}
                    className={`w-8 h-8 rounded-full transition-transform hover:scale-110 ${
                      color === c && tool === "pen" ? "ring-2 ring-primary ring-offset-2 ring-offset-card scale-110" : ""
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={confirm}
                disabled={!hasStrokes}
                aria-label="Use this sketch"
                title="Use this sketch"
                className="w-14 h-14 rounded-full bg-gradient-to-r from-accent to-accent/80 text-accent-foreground shadow-glow-ember flex items-center justify-center hover:scale-105 active:scale-95 transition-transform disabled:opacity-40 disabled:hover:scale-100 shrink-0"
              >
                <Check className="w-6 h-6" />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

export default SketchModal;
