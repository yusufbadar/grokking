import {useEffect} from 'react';
import type {Point} from '../engine/types';
import {prepare, readInk, useCanvas} from './canvas';

interface Props {
  history: React.MutableRefObject<Point[]>;
  version: number;
  metric: 'accuracy' | 'loss';
  scale: 'log' | 'linear';
  maxSteps: number;
  memorizedAt: number | null;
  grokkedAt: number | null;
  p: number;
}

const fmtStep = (s: number) => (s >= 1000 ? `${s / 1000}k` : `${s}`);

// Train vs held-out curves, drawn like Figure 1 (left) and Figure 4 of the paper:
// optimization steps on a log axis, accuracy or loss on the vertical axis.
export function CurveChart({history, version, metric, scale, maxSteps, memorizedAt, grokkedAt, p}: Props) {
  const {ref, size} = useCanvas(2.3);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !size.w) return;
    const ink = readInk();
    const {w, h, dpr} = size;
    const ctx = prepare(canvas, w, h, dpr);
    const pts = history.current;
    const lastStep = pts.length ? pts[pts.length - 1].step : 0;

    const m = {l: 56, r: 92, t: 34, b: 40};
    const pw = w - m.l - m.r;
    const ph = h - m.t - m.b;

    // x scale
    const linMax = Math.max(1000, Math.ceil((lastStep * 1.15) / 500) * 500);
    const xLogMax = Math.log10(maxSteps);
    const X = (step: number) =>
      scale === 'log'
        ? m.l + (Math.log10(step + 1) / xLogMax) * pw
        : m.l + (Math.min(step, linMax) / linMax) * pw;

    // y scale
    const chanceLoss = Math.log(p);
    let yMax = 1;
    if (metric === 'loss') {
      let mx = chanceLoss;
      for (const q of pts) mx = Math.max(mx, q.trainLoss, q.valLoss);
      yMax = Math.ceil(mx + 0.5);
    }
    const Y = (v: number) => m.t + ph - (Math.min(v, yMax) / yMax) * ph;

    ctx.font = `12px ${ink.mono}`;
    ctx.textBaseline = 'middle';

    // horizontal gridlines + labels
    const yTicks = metric === 'accuracy' ? [0, 0.25, 0.5, 0.75, 1] : niceTicks(yMax);
    for (const t of yTicks) {
      const y = Y(t);
      ctx.strokeStyle = `rgba(${ink.rgb}, ${t === 0 ? 1 : 0.14})`;
      ctx.lineWidth = t === 0 ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(m.l, y);
      ctx.lineTo(m.l + pw, y);
      ctx.stroke();
      ctx.fillStyle = ink.ink;
      ctx.textAlign = 'right';
      ctx.fillText(metric === 'accuracy' ? `${Math.round(t * 100)}%` : `${t}`, m.l - 10, y);
    }

    // vertical ticks
    const xTicks =
      scale === 'log' ? [1, 10, 100, 1000, 10000].filter(s => s <= maxSteps) : linearTicks(linMax);
    ctx.textAlign = 'center';
    for (const s of xTicks) {
      const x = X(scale === 'log' ? s - 1 : s);
      ctx.strokeStyle = `rgba(${ink.rgb}, 0.14)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, m.t);
      ctx.lineTo(x, m.t + ph);
      ctx.stroke();
      ctx.fillStyle = ink.ink;
      ctx.fillText(fmtStep(s), x, m.t + ph + 16);
    }
    ctx.textAlign = 'right';
    ctx.fillText('training steps', m.l + pw, m.t + ph + 32);

    // chance level
    const chance = metric === 'accuracy' ? 1 / p : chanceLoss;
    ctx.setLineDash([2, 4]);
    ctx.strokeStyle = `rgba(${ink.rgb}, 0.6)`;
    ctx.beginPath();
    ctx.moveTo(m.l, Y(chance));
    ctx.lineTo(m.l + pw, Y(chance));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = 'left';
    ctx.fillStyle = `rgba(${ink.rgb}, 0.75)`;
    ctx.fillText('random guessing', m.l + pw + 8, Y(chance));

    // phase markers
    const marker = (step: number, label: string) => {
      const x = X(step);
      ctx.strokeStyle = ink.ink;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x, m.t - 6);
      ctx.lineTo(x, m.t + ph);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = ink.ink;
      ctx.font = `600 11px ${ink.body}`;
      ctx.textAlign = 'center';
      ctx.fillText(label, x, m.t - 16);
      ctx.font = `12px ${ink.mono}`;
    };
    if (memorizedAt !== null && grokkedAt !== null) {
      // shade the gap between memorizing and generalizing
      const x0 = X(memorizedAt);
      const x1 = X(grokkedAt);
      ctx.fillStyle = `rgba(${ink.rgb}, 0.06)`;
      ctx.fillRect(x0, m.t, x1 - x0, ph);
    }
    if (memorizedAt !== null) marker(memorizedAt, `MEMORIZED · ${memorizedAt}`);
    if (grokkedAt !== null) marker(grokkedAt, `GROKKED · ${grokkedAt}`);

    // curves
    const key = metric === 'accuracy' ? (['trainAcc', 'valAcc'] as const) : (['trainLoss', 'valLoss'] as const);
    const drawLine = (k: (typeof key)[number], width: number, alpha: number, dash: number[]) => {
      if (pts.length < 2) return;
      ctx.strokeStyle = `rgba(${ink.rgb}, ${alpha})`;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.setLineDash(dash);
      ctx.beginPath();
      let started = false;
      for (const q of pts) {
        if (scale === 'linear' && q.step > linMax) break;
        const x = X(q.step);
        const y = Y(q[k]);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    };
    drawLine(key[0], 2, 0.55, [6, 4]);
    drawLine(key[1], 3, 1, []);

    // end labels
    if (pts.length) {
      const last = pts[pts.length - 1];
      const x = Math.min(X(last.step), m.l + pw);
      let yTrain = Y(last[key[0]]);
      let yVal = Y(last[key[1]]);
      if (Math.abs(yTrain - yVal) < 16) {
        const mid = (yTrain + yVal) / 2;
        const up = metric === 'accuracy' ? last[key[0]] >= last[key[1]] : last[key[0]] > last[key[1]];
        yTrain = mid + (up ? -9 : 9);
        yVal = mid + (up ? 9 : -9);
      }
      ctx.font = `600 12px ${ink.body}`;
      ctx.textAlign = 'left';
      ctx.fillStyle = `rgba(${ink.rgb}, 0.7)`;
      ctx.fillText('seen', x + 8, yTrain);
      ctx.fillStyle = ink.ink;
      ctx.fillText('unseen', x + 8, yVal);
      ctx.beginPath();
      ctx.arc(X(last.step), Y(last[key[1]]), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, size, metric, scale, memorizedAt, grokkedAt, maxSteps, p]);

  return (
    <canvas
      ref={ref}
      className="viz"
      role="img"
      aria-label={`${metric} on seen and unseen equations over training steps`}
    />
  );
}

function niceTicks(max: number) {
  const step = max <= 6 ? 1 : max <= 12 ? 2 : 5;
  const out: number[] = [];
  for (let t = 0; t <= max; t += step) out.push(t);
  return out;
}

function linearTicks(max: number) {
  const step = max <= 2000 ? 250 : max <= 5000 ? 1000 : 2000;
  const out: number[] = [];
  for (let t = 0; t <= max; t += step) out.push(t);
  return out;
}
