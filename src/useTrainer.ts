import {useCallback, useEffect, useRef, useState} from 'react';
import type {FromWorker, Point, ReadyInfo, RunConfig, Snapshot, ToWorker} from './engine/types';

export type Phase = 'ready' | 'memorizing' | 'memorized' | 'grokking' | 'grokked' | 'stuck';

export interface TrainerState {
  info: ReadyInfo | null;
  snap: Snapshot | null;
  running: boolean;
  memorizedAt: number | null; // first step with 99% train accuracy
  grokkedAt: number | null; // first step with 99% held-out accuracy
  phase: Phase;
  last: Point | null;
}

const MEMORIZED = 0.99;
const GROKKED = 0.99;

export function useTrainer(config: RunConfig, weightDecay: number, stepsPerSecond: number) {
  const workerRef = useRef<Worker | null>(null);
  const history = useRef<Point[]>([]);
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<TrainerState>({
    info: null,
    snap: null,
    running: false,
    memorizedAt: null,
    grokkedAt: null,
    phase: 'ready',
    last: null,
  });
  const decayRef = useRef(weightDecay);
  decayRef.current = weightDecay;

  const send = (m: ToWorker) => workerRef.current?.postMessage(m);

  useEffect(() => {
    const w = new Worker(new URL('./trainer.worker.ts', import.meta.url), {type: 'module'});
    workerRef.current = w;
    w.onmessage = (e: MessageEvent<FromWorker>) => {
      const m = e.data;
      if (m.type === 'ready') {
        history.current = [];
        setState({info: m.info, snap: null, running: false, memorizedAt: null, grokkedAt: null, phase: 'ready', last: null});
        return;
      }
      const snap = m.snap;
      history.current.push(...snap.points);
      setVersion(v => v + 1);
      setState(prev => {
        let {memorizedAt, grokkedAt} = prev;
        for (const p of snap.points) {
          if (memorizedAt === null && p.step > 0 && p.trainAcc >= MEMORIZED) memorizedAt = p.step;
          if (grokkedAt === null && p.step > 0 && p.valAcc >= GROKKED) grokkedAt = p.step;
        }
        const last = history.current[history.current.length - 1] ?? null;
        let phase: Phase = 'ready';
        if (snap.step === 0) phase = 'ready';
        else if (grokkedAt !== null) phase = 'grokked';
        else if (memorizedAt === null) phase = 'memorizing';
        else if (last && last.valAcc >= 0.1) phase = 'grokking';
        else if (decayRef.current === 0 && snap.step - memorizedAt > 1500) phase = 'stuck';
        else phase = 'memorized';
        return {...prev, snap, running: snap.running, memorizedAt, grokkedAt, phase, last};
      });
    };
    return () => w.terminate();
  }, []);

  // (Re)build the run whenever the task changes.
  useEffect(() => {
    send({type: 'init', config: {...config, weightDecay: decayRef.current}});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.op, config.trainFrac, config.seed]);

  useEffect(() => send({type: 'decay', weightDecay}), [weightDecay]);
  useEffect(() => send({type: 'speed', stepsPerSecond}), [stepsPerSecond]);

  const play = useCallback(() => send({type: 'play'}), []);
  const pause = useCallback(() => send({type: 'pause'}), []);
  const jump = useCallback((steps: number) => send({type: 'jump', steps}), []);
  const reset = useCallback(
    () => send({type: 'init', config: {...config, weightDecay: decayRef.current}}),
    [config],
  );

  return {state, history, version, play, pause, jump, reset};
}
