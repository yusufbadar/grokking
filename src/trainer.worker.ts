/// <reference lib="webworker" />
// Runs the training loop off the main thread so the page stays smooth.
import {GrokNet, buildDataset, OPS} from './engine/grok.js';
import type {FromWorker, Point, RunConfig, ToWorker} from './engine/types';

const P = 31;
const HIDDEN = 64;
const MAX_STEPS = 10000;

let net: GrokNet | null = null;
let data: ReturnType<typeof buildDataset> | null = null;
let running = false;
let stepsPerSecond = 120;
let pending: Point[] = [];
let lastPost = 0;
let budget = 0;
let lastTick = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let bMin = 0;

const post = (m: FromWorker, transfer: Transferable[] = []) =>
  (self as DedicatedWorkerGlobalScope).postMessage(m, transfer);

function shouldRecord(step: number) {
  if (step <= 100) return true;
  if (step <= 1000) return step % 5 === 0;
  return step % 20 === 0;
}

function init(config: RunConfig) {
  data = buildDataset({p: P, op: config.op, trainFrac: config.trainFrac, seed: config.seed});
  net = new GrokNet({
    p: P,
    hidden: HIDDEN,
    act: 'quad',
    lr: 0.003,
    wd: config.weightDecay,
    initScale: 2.5,
    seed: config.seed,
  });
  running = false;
  pending = [];
  const split = new Uint8Array(P * P).fill(2);
  const answers = new Int16Array(P * P).fill(-1);
  for (let i = 0; i < data.train.n; i++) split[data.train.a[i] * P + data.train.b[i]] = 1;
  for (let i = 0; i < data.val.n; i++) split[data.val.a[i] * P + data.val.b[i]] = 0;
  const fn = OPS[config.op].fn;
  for (let a = 0; a < P; a++)
    for (let b = OPS[config.op].bMin; b < P; b++) answers[a * P + b] = fn(a, b, P);
  post({
    type: 'ready',
    info: {p: P, hidden: HIDDEN, maxSteps: MAX_STEPS, nTrain: data.train.n, nVal: data.val.n, split, answers},
  });
  const v = net.evaluate(data.val);
  const t = net.evaluate(data.train);
  pending.push({step: 0, trainAcc: t.acc, valAcc: v.acc, trainLoss: t.loss, valLoss: v.loss});
  snapshot();
}

function trainSteps(n: number) {
  if (!net || !data) return;
  for (let i = 0; i < n && net.t < MAX_STEPS; i++) {
    const r = net.step(data.train);
    const s = net.t;
    if (shouldRecord(s)) {
      const v = net.evaluate(data.val);
      pending.push({step: s, trainAcc: r.acc, valAcc: v.acc, trainLoss: r.loss, valLoss: v.loss});
    }
  }
}

function snapshot() {
  if (!net) return;
  const predictions = net.predictAll();
  // cells that do not exist (division by zero) are marked -1
  for (let a = 0; a < P; a++) for (let b = 0; b < bMin; b++) predictions[a * P + b] = -1;
  const look = net.inspect();
  const done = net.t >= MAX_STEPS;
  if (done) running = false;
  post(
    {
      type: 'snapshot',
      snap: {
        step: net.t,
        running,
        done,
        points: pending,
        weightNorm: net.weightNorm(),
        predictions,
        waves: look.waves,
        purity: look.purity,
        ring: look.ring,
        kStar: look.kStar,
      },
    },
    [predictions.buffer, look.waves.buffer, look.purity.buffer, look.ring.buffer],
  );
  pending = [];
  lastPost = performance.now();
}

function loop() {
  timer = null;
  if (!running || !net) return;
  const now = performance.now();
  const dt = Math.min(0.1, (now - lastTick) / 1000);
  lastTick = now;
  budget += dt * stepsPerSecond;
  const start = performance.now();
  while (budget >= 1 && performance.now() - start < 40) {
    const chunk = Math.min(Math.floor(budget), 10);
    trainSteps(chunk);
    budget -= chunk;
    if (net.t >= MAX_STEPS) break;
  }
  if (budget > stepsPerSecond * 0.2) budget = stepsPerSecond * 0.2; // do not pile up
  if (performance.now() - lastPost > 66 || net.t >= MAX_STEPS) snapshot();
  if (running) timer = setTimeout(loop, 4);
}

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  switch (m.type) {
    case 'init':
      if (timer) clearTimeout(timer);
      timer = null;
      bMin = OPS[m.config.op].bMin;
      init(m.config);
      break;
    case 'play':
      if (!net || net.t >= MAX_STEPS) return;
      running = true;
      lastTick = performance.now();
      budget = 0;
      if (!timer) loop();
      break;
    case 'pause':
      running = false;
      snapshot();
      break;
    case 'decay':
      // Weight decay can be changed in the middle of a run.
      if (net) net.cfg.wd = m.weightDecay;
      break;
    case 'speed':
      stepsPerSecond = m.stepsPerSecond;
      break;
    case 'jump':
      trainSteps(m.steps);
      snapshot();
      break;
  }
};
