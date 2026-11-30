export function mulberry32(seed: number): () => number;
export const OPS: Record<string, {label: string; fn: (a: number, b: number, p: number) => number; bMin: number}>;
export interface Split {a: Int32Array; b: Int32Array; c: Int32Array; n: number}
export function buildDataset(o: {p: number; op: string; trainFrac: number; seed: number}): {train: Split; val: Split; all: number[][]};
export class GrokNet {
  constructor(cfg: Record<string, unknown>);
  p: number;
  H: number;
  t: number;
  cfg: {wd: number} & Record<string, unknown>;
  step(ds: Split, wdOverride?: number): {loss: number; acc: number};
  evaluate(ds: Split): {acc: number; loss: number};
  predictAll(): Int16Array;
  weightNorm(): number;
  inspect(): {waves: Float32Array; freq: Int16Array; purity: Float32Array; kStar: number; groupSize: number; ring: Float32Array};
}
