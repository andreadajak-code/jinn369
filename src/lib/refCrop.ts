import type { CSSProperties } from "react";

export interface RefCrop {
  /** zoom factor, 1 = fill */
  scale: number;
  /** horizontal focus point in percent (0-100) */
  x: number;
  /** vertical focus point in percent (0-100) */
  y: number;
}

export const DEFAULT_REF_CROP: RefCrop = { scale: 1, x: 50, y: 50 };

export const parseRefCrop = (raw: unknown): RefCrop => {
  if (!raw || typeof raw !== "object") return DEFAULT_REF_CROP;
  const r = raw as Partial<RefCrop>;
  return {
    scale: typeof r.scale === "number" ? Math.min(3, Math.max(1, r.scale)) : 1,
    x: typeof r.x === "number" ? Math.min(100, Math.max(0, r.x)) : 50,
    y: typeof r.y === "number" ? Math.min(100, Math.max(0, r.y)) : 50,
  };
};

/** Styles for an <img className="w-full h-full object-cover"> inside a square frame */
export const refCropStyle = (raw: unknown): CSSProperties => {
  const c = parseRefCrop(raw);
  return {
    objectPosition: `${c.x}% ${c.y}%`,
    transform: c.scale !== 1 ? `scale(${c.scale})` : undefined,
    transformOrigin: `${c.x}% ${c.y}%`,
  };
};
