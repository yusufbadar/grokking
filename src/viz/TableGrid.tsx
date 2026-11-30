import {useEffect, useState} from 'react';
import {prepare, readInk, useCanvas} from './canvas';

interface Props {
  p: number;
  split: Uint8Array;
  answers: Int16Array;
  predictions: Int16Array | null;
  symbol: string;
  onHover: (cell: {a: number; b: number} | null) => void;
}

// The whole operation table, one square per equation "a op b".
// Squares the network trained on are hatched. Squares it never saw turn
// solid once the network answers them correctly.
export function TableGrid({p, split, answers, predictions, onHover}: Props) {
  const {ref, size} = useCanvas(1);
  const [hover, setHover] = useState<{a: number; b: number} | null>(null);

  const geom = (w: number) => {
    const pad = 22;
    const cell = (w - pad) / p;
    return {pad, cell};
  };

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !size.w) return;
    const ink = readInk();
    const {w, h, dpr} = size;
    const ctx = prepare(canvas, w, h, dpr);
    const {pad, cell} = geom(w);
    const gap = Math.max(1, cell * 0.12);

    ctx.font = `10px ${ink.mono}`;
    ctx.fillStyle = ink.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < p; i += 5) {
      ctx.fillText(String(i), pad + i * cell + cell / 2, pad / 2);
      ctx.fillText(String(i), pad / 2, pad + i * cell + cell / 2);
    }

    for (let a = 0; a < p; a++) {
      for (let b = 0; b < p; b++) {
        const x = pad + b * cell + gap / 2;
        const y = pad + a * cell + gap / 2;
        const s = cell - gap;
        const idx = a * p + b;
        const kind = split[idx];
        if (kind === 2) continue;
        if (kind === 1) {
          ctx.fillStyle = `rgba(${ink.rgb}, 0.16)`;
          ctx.fillRect(x, y, s, s);
          continue;
        }
        const right = predictions ? predictions[idx] === answers[idx] : false;
        if (right) {
          ctx.fillStyle = ink.ink;
          ctx.fillRect(x, y, s, s);
        } else {
          ctx.strokeStyle = `rgba(${ink.rgb}, 0.55)`;
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
        }
      }
    }
    if (hover) {
      ctx.strokeStyle = ink.ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(pad + hover.b * cell - 1, pad + hover.a * cell - 1, cell + 2, cell + 2);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, split, answers, predictions, hover, p]);

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const {pad, cell} = geom(r.width);
    const b = Math.floor((e.clientX - r.left - pad) / cell);
    const a = Math.floor((e.clientY - r.top - pad) / cell);
    const next = a >= 0 && b >= 0 && a < p && b < p && split[a * p + b] !== 2 ? {a, b} : null;
    if (next?.a !== hover?.a || next?.b !== hover?.b) {
      setHover(next);
      onHover(next);
    }
  };

  return (
    <canvas
      ref={ref}
      className="viz viz-square"
      role="img"
      aria-label="The full table of equations. Hatched squares were used for training. Solid squares are unseen equations the network now answers correctly."
      onPointerMove={handleMove}
      onPointerLeave={() => {
        setHover(null);
        onHover(null);
      }}
    />
  );
}
