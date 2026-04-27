import { useEffect, useRef, useState } from "react";

/**
 * Cycles through a list of example prompts, displaying each with a
 * character-by-character "typing in" animation. Once a prompt is fully typed
 * it lingers for a moment, then erases (faster) before the next one types in.
 *
 * Order is randomised per cycle (Fisher-Yates), with no repeats inside a cycle.
 *
 * Pauses while `paused` is true (e.g. user is typing or generating).
 */
export function useTypingPlaceholder(
  prompts: string[],
  opts: {
    typeMs?: number;
    eraseMs?: number;
    holdMs?: number;
    gapMs?: number;
    paused?: boolean;
  } = {},
): string {
  const { typeMs = 45, eraseMs = 20, holdMs = 1800, gapMs = 350, paused = false } = opts;

  const [text, setText] = useState("");
  const orderRef = useRef<number[]>([]);
  const cursorRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reshuffle = () => {
    const idx = prompts.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    orderRef.current = idx;
    cursorRef.current = 0;
  };

  useEffect(() => {
    if (paused || prompts.length === 0) {
      if (timerRef.current) clearTimeout(timerRef.current);
      return;
    }

    if (orderRef.current.length === 0) reshuffle();

    let cancelled = false;
    const schedule = (fn: () => void, ms: number) => {
      timerRef.current = setTimeout(() => {
        if (!cancelled) fn();
      }, ms);
    };

    const typeNext = () => {
      if (cursorRef.current >= orderRef.current.length) reshuffle();
      const target = prompts[orderRef.current[cursorRef.current]];
      let i = 0;
      const typeChar = () => {
        if (cancelled) return;
        i++;
        setText(target.slice(0, i));
        if (i < target.length) {
          schedule(typeChar, typeMs);
        } else {
          schedule(eraseAll, holdMs);
        }
      };
      const eraseAll = () => {
        if (cancelled) return;
        let j = target.length;
        const eraseChar = () => {
          if (cancelled) return;
          j--;
          setText(target.slice(0, Math.max(0, j)));
          if (j > 0) {
            schedule(eraseChar, eraseMs);
          } else {
            cursorRef.current += 1;
            schedule(typeNext, gapMs);
          }
        };
        eraseChar();
      };
      setText("");
      schedule(typeChar, typeMs);
    };

    typeNext();

    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, prompts.length]);

  return text;
}
