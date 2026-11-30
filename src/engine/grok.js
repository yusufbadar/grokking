// Tiny grokking engine: a 1-hidden-layer network trained on a full modular
// arithmetic table (a op b mod p) with AdamW. Pure JS, no dependencies, so it
// runs in a Web Worker in the browser and in Node for tuning.

export function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function modInverse(b, p) {
  for (let x = 1; x < p; x++) if ((b * x) % p === 1) return x;
  return 0;
}

export const OPS = {
  add: { label: 'x + y', fn: (a, b, p) => (a + b) % p, bMin: 0 },
  sub: { label: 'x − y', fn: (a, b, p) => (((a - b) % p) + p) % p, bMin: 0 },
  div: { label: 'x ÷ y', fn: (a, b, p) => (a * modInverse(b, p)) % p, bMin: 1 },
};

export function buildDataset({ p, op, trainFrac, seed }) {
  const rand = mulberry32(seed * 7919 + 17);
  const all = [];
  const { fn, bMin } = OPS[op];
  for (let a = 0; a < p; a++)
    for (let b = bMin; b < p; b++) all.push([a, b, fn(a, b, p)]);
  // Fisher-Yates shuffle, then split.
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  const nTrain = Math.round(all.length * trainFrac);
  const pack = (rows) => ({
    a: Int32Array.from(rows, (r) => r[0]),
    b: Int32Array.from(rows, (r) => r[1]),
    c: Int32Array.from(rows, (r) => r[2]),
    n: rows.length,
  });
  return { train: pack(all.slice(0, nTrain)), val: pack(all.slice(nTrain)), all };
}

export class GrokNet {
  constructor(cfg) {
    this.cfg = { p: 31, hidden: 128, lr: 1e-3, wd: 1.0, initScale: 1.0, act: 'relu', beta1: 0.9, beta2: 0.98, seed: 1, ...cfg };
    const { p, hidden: H, initScale, seed } = this.cfg;
    const rand = mulberry32(seed);
    const gauss = () => {
      const u = Math.max(rand(), 1e-12), v = rand();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
    this.p = p; this.H = H;
    // W1: H x 2p (one-hot of a in cols 0..p-1, b in cols p..2p-1). Stored col-major by input: W1[i*H + h]
    this.W1 = new Float64Array(2 * p * H);
    this.b1 = new Float64Array(H);
    this.W2 = new Float64Array(p * H); // W2[c*H + h]
    this.b2 = new Float64Array(p);
    const s1 = initScale / Math.sqrt(2), s2 = initScale / Math.sqrt(H);
    for (let i = 0; i < this.W1.length; i++) this.W1[i] = gauss() * s1;
    for (let i = 0; i < this.W2.length; i++) this.W2[i] = gauss() * s2;
    this.params = [this.W1, this.b1, this.W2, this.b2];
    this.decay = [true, false, true, false];
    this.m = this.params.map((x) => new Float64Array(x.length));
    this.v = this.params.map((x) => new Float64Array(x.length));
    this.g = this.params.map((x) => new Float64Array(x.length));
    this.t = 0;
    this.hBuf = new Float64Array(H);
    this.preBuf = new Float64Array(H);
    this.quad = this.cfg.act === 'quad';
    this.zBuf = new Float64Array(p);
  }

  // Forward one example; fills hBuf (post-activation) and zBuf (logits). Returns pre-activation sign via hBuf>0.
  forward(a, b) {
    const { H, p, W1, b1, W2, b2, hBuf, zBuf } = this;
    const oa = a * H, ob = (p + b) * H;
    for (let h = 0; h < H; h++) {
      const x = W1[oa + h] + W1[ob + h] + b1[h];
      this.preBuf[h] = x;
      hBuf[h] = this.quad ? x * x : x > 0 ? x : 0;
    }
    for (let c = 0; c < p; c++) {
      let s = b2[c];
      const o = c * H;
      for (let h = 0; h < H; h++) s += W2[o + h] * hBuf[h];
      zBuf[c] = s;
    }
    return zBuf;
  }

  evaluate(ds) {
    let correct = 0, loss = 0;
    const { p, zBuf } = this;
    for (let i = 0; i < ds.n; i++) {
      this.forward(ds.a[i], ds.b[i]);
      let mx = -Infinity, arg = 0;
      for (let c = 0; c < p; c++) if (zBuf[c] > mx) { mx = zBuf[c]; arg = c; }
      let se = 0;
      for (let c = 0; c < p; c++) se += Math.exp(zBuf[c] - mx);
      loss += Math.log(se) + mx - zBuf[ds.c[i]];
      if (arg === ds.c[i]) correct++;
    }
    return { acc: ds.n ? correct / ds.n : 0, loss: ds.n ? loss / ds.n : 0 };
  }

  predictAll() {
    const { p, zBuf } = this;
    const out = new Int16Array(p * p);
    for (let a = 0; a < p; a++)
      for (let b = 0; b < p; b++) {
        this.forward(a, b);
        let mx = -Infinity, arg = 0;
        for (let c = 0; c < p; c++) if (zBuf[c] > mx) { mx = zBuf[c]; arg = c; }
        out[a * p + b] = arg;
      }
    return out;
  }

  // One full-batch AdamW step on ds (optionally a minibatch index list).
  step(ds, wdOverride) {
    const { H, p, W1, W2, hBuf, zBuf, g } = this;
    const [gW1, gb1, gW2, gb2] = g;
    for (const x of g) x.fill(0);
    const dh = new Float64Array(H);
    const n = ds.n, inv = 1 / n;
    let lossSum = 0, correct = 0;
    for (let i = 0; i < n; i++) {
      const a = ds.a[i], b = ds.b[i], y = ds.c[i];
      this.forward(a, b);
      let mx = -Infinity, arg = 0;
      for (let c = 0; c < p; c++) if (zBuf[c] > mx) { mx = zBuf[c]; arg = c; }
      if (arg === y) correct++;
      let se = 0;
      for (let c = 0; c < p; c++) { zBuf[c] = Math.exp(zBuf[c] - mx); se += zBuf[c]; }
      lossSum += Math.log(se) - Math.log(zBuf[y]);
      dh.fill(0);
      for (let c = 0; c < p; c++) {
        const dz = (zBuf[c] / se - (c === y ? 1 : 0)) * inv;
        gb2[c] += dz;
        const o = c * H;
        for (let h = 0; h < H; h++) { gW2[o + h] += dz * hBuf[h]; dh[h] += dz * W2[o + h]; }
      }
      const oa = a * H, ob = (p + b) * H;
      const pre = this.preBuf;
      for (let h = 0; h < H; h++) {
        let d;
        if (this.quad) d = 2 * pre[h] * dh[h];
        else { if (pre[h] <= 0) continue; d = dh[h]; }
        gW1[oa + h] += d; gW1[ob + h] += d; gb1[h] += d;
      }
    }
    // AdamW update
    this.t++;
    const { lr, beta1, beta2 } = this.cfg;
    const wd = wdOverride ?? this.cfg.wd;
    const bc1 = 1 - Math.pow(beta1, this.t), bc2 = 1 - Math.pow(beta2, this.t);
    for (let k = 0; k < 4; k++) {
      const P = this.params[k], G = g[k], M = this.m[k], V = this.v[k];
      const dec = this.decay[k] ? lr * wd : 0;
      for (let i = 0; i < P.length; i++) {
        const gi = G[i];
        M[i] = beta1 * M[i] + (1 - beta1) * gi;
        V[i] = beta2 * V[i] + (1 - beta2) * gi * gi;
        P[i] -= lr * (M[i] / bc1) / (Math.sqrt(V[i] / bc2) + 1e-8) + dec * P[i];
      }
    }
    return { loss: lossSum / n, acc: correct / n };
  }

  weightNorm() {
    let s = 0;
    for (const P of [this.W1, this.W2]) for (let i = 0; i < P.length; i++) s += P[i] * P[i];
    return Math.sqrt(s);
  }

  // Look inside the first layer. Column a of W1 is what the network "sees"
  // for the number a. For every hidden neuron we take its weights across
  // a = 0..p-1 and ask how much of that curve is a single sine wave
  // (its "purity"). Memorizing networks look like noise; grokked ones turn
  // into clean waves, one frequency per neuron.
  inspect() {
    const { p, H, W1 } = this;
    const K = (p - 1) / 2;
    const cosT = [], sinT = [];
    for (let k = 1; k <= K; k++) {
      const c = new Float64Array(p), s = new Float64Array(p);
      for (let a = 0; a < p; a++) { c[a] = Math.cos((2 * Math.PI * k * a) / p); s[a] = Math.sin((2 * Math.PI * k * a) / p); }
      cosT.push(c); sinT.push(s);
    }
    const waves = new Float32Array(H * p); // centred weights, neuron-major
    const freq = new Int16Array(H), purity = new Float32Array(H), power = new Float32Array(H);
    for (let h = 0; h < H; h++) {
      let mean = 0;
      for (let a = 0; a < p; a++) mean += W1[a * H + h];
      mean /= p;
      let tot = 0;
      for (let a = 0; a < p; a++) { const w = W1[a * H + h] - mean; waves[h * p + a] = w; tot += w * w; }
      let best = 0, bk = 1;
      for (let k = 0; k < K; k++) {
        let re = 0, im = 0;
        for (let a = 0; a < p; a++) { const w = waves[h * p + a]; re += w * cosT[k][a]; im += w * sinT[k][a]; }
        const pw = (2 * (re * re + im * im)) / p;
        if (pw > best) { best = pw; bk = k + 1; }
      }
      freq[h] = bk; purity[h] = tot > 0 ? best / tot : 0; power[h] = tot;
    }
    // The clock: neurons that share the most common frequency, projected to 2D.
    const score = new Float64Array(K + 1);
    for (let h = 0; h < H; h++) score[freq[h]] += purity[h] * purity[h] * power[h];
    let kStar = 1;
    for (let k = 1; k <= K; k++) if (score[k] > score[kStar]) kStar = k;
    const group = [];
    for (let h = 0; h < H; h++) if (freq[h] === kStar) group.push(h);
    const ring = pca2(waves, p, group);
    return { waves, freq, purity, kStar, groupSize: group.length, ring };
  }
}

// Top two principal components of the p x m matrix made from the chosen
// neurons. Returns p points, rotated so that 0 sits at the top and 1 sits
// clockwise of it, which keeps the picture steady from frame to frame.
function pca2(waves, p, group) {
  const m = group.length;
  const pts = new Float32Array(2 * p);
  if (m < 2) return pts;
  const C = new Float64Array(m * m);
  for (let i = 0; i < m; i++)
    for (let j = i; j < m; j++) {
      let s = 0;
      const oi = group[i] * p, oj = group[j] * p;
      for (let a = 0; a < p; a++) s += waves[oi + a] * waves[oj + a];
      C[i * m + j] = C[j * m + i] = s;
    }
  const vecs = [];
  for (let n = 0; n < 2; n++) {
    let v = new Float64Array(m);
    for (let i = 0; i < m; i++) v[i] = Math.sin(i * 12.9898 + n * 78.233) + 1.5;
    for (let it = 0; it < 80; it++) {
      const w = new Float64Array(m);
      for (let i = 0; i < m; i++) { let s = 0; for (let j = 0; j < m; j++) s += C[i * m + j] * v[j]; w[i] = s; }
      for (const u of vecs) { let d = 0; for (let i = 0; i < m; i++) d += w[i] * u[i]; for (let i = 0; i < m; i++) w[i] -= d * u[i]; }
      let nrm = 0; for (let i = 0; i < m; i++) nrm += w[i] * w[i];
      nrm = Math.sqrt(nrm) || 1;
      for (let i = 0; i < m; i++) w[i] /= nrm;
      v = w;
    }
    vecs.push(v);
  }
  let maxR = 1e-9;
  for (let a = 0; a < p; a++) {
    let x = 0, y = 0;
    for (let i = 0; i < m; i++) { const w = waves[group[i] * p + a]; x += w * vecs[0][i]; y += w * vecs[1][i]; }
    pts[2 * a] = x; pts[2 * a + 1] = y;
    maxR = Math.max(maxR, Math.hypot(x, y));
  }
  // rotate so point 0 is at 12 o'clock; flip so point 1 lies clockwise.
  const rot = -Math.PI / 2 - Math.atan2(pts[1], pts[0]);
  const cr = Math.cos(rot), sr = Math.sin(rot);
  for (let a = 0; a < p; a++) {
    const x = pts[2 * a], y = pts[2 * a + 1];
    pts[2 * a] = (x * cr - y * sr) / maxR; pts[2 * a + 1] = (x * sr + y * cr) / maxR;
  }
  if (pts[2] < 0) for (let a = 0; a < p; a++) pts[2 * a] = -pts[2 * a];
  return pts;
}
