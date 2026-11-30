export type Op = 'add' | 'sub' | 'div';

export interface RunConfig {
  op: Op;
  trainFrac: number;
  weightDecay: number;
  seed: number;
}

export interface Point {
  step: number;
  trainAcc: number;
  valAcc: number;
  trainLoss: number;
  valLoss: number;
}

export interface Snapshot {
  step: number;
  running: boolean;
  done: boolean;
  points: Point[]; // new points since the previous snapshot
  weightNorm: number;
  predictions: Int16Array; // p*p, -1 where the equation does not exist
  waves: Float32Array; // H*p, neuron-major
  purity: Float32Array; // H
  ring: Float32Array; // 2*p
  kStar: number;
}

export interface ReadyInfo {
  p: number;
  hidden: number;
  maxSteps: number;
  nTrain: number;
  nVal: number;
  // 1 = in the training set, 0 = held out, 2 = not defined (division by 0)
  split: Uint8Array;
  answers: Int16Array; // p*p true answers (-1 when undefined)
}

export type ToWorker =
  | {type: 'init'; config: RunConfig}
  | {type: 'play'}
  | {type: 'pause'}
  | {type: 'speed'; stepsPerSecond: number}
  | {type: 'decay'; weightDecay: number}
  | {type: 'jump'; steps: number};

export type FromWorker =
  | {type: 'ready'; info: ReadyInfo}
  | {type: 'snapshot'; snap: Snapshot};
