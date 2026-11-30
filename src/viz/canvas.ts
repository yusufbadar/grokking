import {useEffect, useRef, useState} from 'react';

// Colours come from the theme tokens so the drawings match the Astryx UI.
export interface Ink {
  ink: string;
  paper: string;
  rgb: string; // "31, 43, 224" for alpha blends
  mono: string;
  body: string;
  display: string;
}

function hexToRgb(hex: string) {
  const h = hex.trim().replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h.slice(0, 6), 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

// Theme tokens can be written as light-dark(...) or other CSS the canvas API
// cannot parse, so let the browser resolve each one to rgb() first.
function resolveColor(host: Element, token: string, fallback: string) {
  const probe = document.createElement('span');
  probe.style.color = `var(${token}, ${fallback})`;
  probe.style.display = 'none';
  host.appendChild(probe);
  const c = getComputedStyle(probe).color;
  probe.remove();
  return c || fallback;
}

function rgbParts(color: string, fallback: string) {
  const m = color.match(/rgba?\(([^)]+)\)/);
  if (!m) return color.startsWith('#') ? hexToRgb(color) : fallback;
  return m[1].split(/[ ,/]+/).filter(Boolean).slice(0, 3).join(', ');
}

let cached: {theme: string; ink: Ink} | null = null;

// Read at draw time, not at first render: the Theme provider applies its
// attribute in an effect, which runs after the effects of its children.
export function readInk(): Ink {
  const host = document.querySelector('[data-astryx-theme]') ?? document.body;
  const theme = host.getAttribute('data-astryx-theme') ?? '';
  if (cached && cached.theme === theme) return cached.ink;
  const ink = computeInk(host);
  if (theme) cached = {theme, ink};
  return ink;
}

function computeInk(host: Element): Ink {
  const cs = getComputedStyle(host);
  const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  const ink = resolveColor(host, '--color-accent', '#1F2BE0');
  return {
    ink,
    paper: resolveColor(host, '--color-background-body', '#F0EBDE'),
    rgb: rgbParts(ink, '31, 43, 224'),
    mono: v('--font-family-code', '"DM Mono", monospace'),
    body: v('--font-family-body', '"Hanken Grotesk", sans-serif'),
    display: v('--font-family-heading', 'Newsreader, Georgia, serif'),
  };
}

// A canvas that tracks its CSS size and device pixel ratio.
export function useCanvas(aspect: number) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({w: 0, h: 0, dpr: 1});
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = Math.round(w / aspect);
      setSize({w, h, dpr: Math.min(2, window.devicePixelRatio || 1)});
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspect]);
  return {ref, size};
}

export function prepare(canvas: HTMLCanvasElement, w: number, h: number, dpr: number) {
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  canvas.style.height = `${h}px`;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return ctx;
}
