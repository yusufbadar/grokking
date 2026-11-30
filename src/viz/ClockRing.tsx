import {useEffect, useRef} from 'react';
import {prepare, readInk, useCanvas} from './canvas';

interface Props {
  ring: Float32Array | null;
  p: number;
  version: number;
}

// The numbers 0..p-1 placed where the network's neurons put them.
// We take the neurons that share one frequency and project them onto
// two directions (PCA). After grokking the numbers sit on a circle:
// the network has rebuilt the face of a clock.
export function ClockRing({ring, p, version}: Props) {
  const {ref, size} = useCanvas(1);
  const shown = useRef<Float32Array | null>(null);
  const target = useRef<Float32Array | null>(null);
  const raf = useRef(0);

  useEffect(() => {
    if (!ring) return;
    target.current = ring.slice();
    if (!shown.current || shown.current.length !== ring.length) shown.current = ring.slice();
  }, [ring, version]);

  useEffect(() => {
    const draw = () => {
      raf.current = requestAnimationFrame(draw);
      const canvas = ref.current;
      if (!canvas || !size.w || !shown.current || !target.current) return;
      const ink = readInk();
      const s = shown.current;
      const t = target.current;
      for (let i = 0; i < s.length; i++) s[i] += (t[i] - s[i]) * 0.18;

      const {w, h, dpr} = size;
      const ctx = prepare(canvas, w, h, dpr);
      const cx = w / 2;
      const cy = h / 2;
      const R = Math.min(w, h) / 2 - 30;

      ctx.strokeStyle = `rgba(${ink.rgb}, 0.18)`;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // connect a -> a+1: on a perfect clock this draws a star
      ctx.strokeStyle = `rgba(${ink.rgb}, 0.28)`;
      ctx.beginPath();
      for (let a = 0; a <= p; a++) {
        const i = a % p;
        const x = cx + s[2 * i] * R;
        const y = cy + s[2 * i + 1] * R;
        if (a === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // dots on the ring, labels pushed outward so neighbours do not collide
      ctx.font = `11px ${ink.mono}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let a = 0; a < p; a++) {
        const px = s[2 * a];
        const py = s[2 * a + 1];
        const x = cx + px * R;
        const y = cy + py * R;
        ctx.fillStyle = ink.ink;
        ctx.beginPath();
        ctx.arc(x, y, a === 0 ? 5 : 3, 0, Math.PI * 2);
        ctx.fill();
        const len = Math.hypot(px, py) || 1;
        const lx = x + (px / len) * 14;
        const ly = y + (py / len) * 14;
        ctx.fillStyle = ink.ink;
        ctx.font = a === 0 ? `600 12px ${ink.mono}` : `11px ${ink.mono}`;
        ctx.fillText(String(a), lx, ly);
      }
    };
    raf.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, p]);

  return (
    <canvas
      ref={ref}
      className="viz viz-square"
      role="img"
      aria-label="The numbers as the network arranges them internally. After grokking they lie on a circle."
    />
  );
}
