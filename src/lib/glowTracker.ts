// One global pointer listener powers the mouse-tracking glow on every card
// (.glass-card / .glow-card) and the 3D tilt on cards marked .glow-tilt.
const SELECTOR = ".glass-card, .glow-card, .glow-btn";
let active: HTMLElement | null = null;
let frame = 0;
let last: PointerEvent | null = null;

const reset = (el: HTMLElement) => {
  el.style.setProperty("--rx", "0deg");
  el.style.setProperty("--ry", "0deg");
  el.removeAttribute("data-glow");
};

const update = () => {
  frame = 0;
  const e = last;
  if (!e) return;
  const target = (e.target as Element | null)?.closest?.(SELECTOR) as HTMLElement | null;
  if (active && active !== target) reset(active);
  active = target;
  if (!target) return;
  const r = target.getBoundingClientRect();
  const x = e.clientX - r.left;
  const y = e.clientY - r.top;
  target.style.setProperty("--mouse-x", `${x}px`);
  target.style.setProperty("--mouse-y", `${y}px`);
  target.setAttribute("data-glow", "");
  if (target.classList.contains("glow-tilt") && e.pointerType === "mouse") {
    const rx = Math.max(-8, Math.min(8, (r.height / 2 - y) / 25));
    const ry = Math.max(-8, Math.min(8, (x - r.width / 2) / 25));
    target.style.setProperty("--rx", `${rx}deg`);
    target.style.setProperty("--ry", `${ry}deg`);
  }
};

export function initGlowTracker() {
  if (typeof window === "undefined") return;
  const onMove = (e: PointerEvent) => {
    last = e;
    if (!frame) frame = requestAnimationFrame(update);
  };
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerdown", onMove, { passive: true });
  document.addEventListener("pointerleave", () => active && reset(active));
  window.addEventListener("pointerup", (e) => {
    if (e.pointerType !== "mouse" && active) { reset(active); active = null; }
  });
}
