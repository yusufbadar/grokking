import {useEffect} from 'react';
import {prepare, readInk, useCanvas} from './canvas';

interface Props {
  waves: Float32Array | null;
  purity: Float32Array | null;
  p: number;
  hidden: number;
}

export const CLEAN = 0.7;

// Each tile is one hidden neuron: its input weight for every number 0..p-1.
// While the network memorizes the tiles look like static. When it groks,
// most of them settle into clean waves.
export function NeuronWall({waves, purity, p, hidden}: Props) {
  const cols = 8;
  const rows = Math.ceil(hidden / cols);
  const {ref, size} = useCanvas(cols / rows / 0.62);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !size.w) return;
    const ink = readInk();
    const {w, h, dpr} = size;
    const ctx = prepare(canvas, w, h, dpr);
    const gx = 6;
    const tw = (w - gx * (cols - 1)) / cols;
    const th = (h - gx * (rows - 1)) / rows;
    for (let n = 0; n < hidden; n++) {
      const cx = (n % cols) * (tw + gx);
      const cy = Math.floor(n / cols) * (th + gx);
      const clean = purity ? purity[n] >= CLEAN : false;
      ctx.fillStyle = clean ? `rgba(${ink.rgb}, 0.07)` : 'transparent';
      ctx.fillRect(cx, cy, tw, th);
      ctx.strokeStyle = `rgba(${ink.rgb}, ${clean ? 0.9 : 0.2})`;
      ctx.lineWidth = 1;
      ctx.strokeRect(cx + 0.5, cy + 0.5, tw - 1, th - 1);
      if (!waves) continue;
      let mx = 1e-9;
      for (let a = 0; a < p; a++) mx = Math.max(mx, Math.abs(waves[n * p + a]));
      ctx.strokeStyle = `rgba(${ink.rgb}, ${clean ? 1 : 0.45})`;
      ctx.lineWidth = clean ? 1.6 : 1.1;
      ctx.beginPath();
      for (let a = 0; a < p; a++) {
        const x = cx + 4 + (a / (p - 1)) * (tw - 8);
        const y = cy + th / 2 - (waves[n * p + a] / mx) * (th / 2 - 5);
        if (a === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waves, purity, size, p, hidden]);

  return (
    <canvas
      ref={ref}
      className="viz"
      role="img"
      aria-label="Input weights of each hidden neuron across the numbers. Clean waves mean the neuron has found a pattern."
    />
  );
}
