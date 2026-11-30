import {useEffect, useMemo, useState} from 'react';
import {Layout, LayoutContent, VStack, HStack, StackItem} from '@astryxdesign/core/Layout';
import {Text, Heading} from '@astryxdesign/core/Text';
import {Card} from '@astryxdesign/core/Card';
import {Button} from '@astryxdesign/core/Button';
import {Grid} from '@astryxdesign/core/Grid';
import {Divider} from '@astryxdesign/core/Divider';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Slider} from '@astryxdesign/core/Slider';
import {Stepper, Step} from '@astryxdesign/core/Stepper';
import {Kbd} from '@astryxdesign/core/Kbd';
import {Link} from '@astryxdesign/core/Link';
import type {Op, RunConfig} from './engine/types';
import {useTrainer, type Phase} from './useTrainer';
import {CurveChart} from './viz/CurveChart';
import {TableGrid} from './viz/TableGrid';
import {NeuronWall, CLEAN} from './viz/NeuronWall';
import {ClockRing} from './viz/ClockRing';

const SPEEDS = {slow: 40, normal: 120, fast: 1000} as const;
type Speed = keyof typeof SPEEDS;

const OP_SYMBOL: Record<Op, string> = {add: '+', sub: '−', div: '÷'};
const PAPER_URL = 'https://arxiv.org/abs/2201.02177';

function story(phase: Phase, gap: number | null, nTrain: number, nVal: number) {
  switch (phase) {
    case 'ready':
      return `Press Train. The network sees ${nTrain} equations. ${nVal} more are hidden from it.`;
    case 'memorizing':
      return 'Memorizing. It is learning the equations it can see by heart.';
    case 'memorized':
      return 'Memorized. Perfect on what it has seen, still guessing on the rest. Most people would stop here.';
    case 'grokking':
      return 'Grokking. Weight decay keeps squeezing the weights, and a general rule takes over.';
    case 'grokked':
      return `Grokked. It now solves equations it never saw, ${gap ?? '?'}× more steps after it memorized.`;
    case 'stuck':
      return 'Stuck. With weight decay off, memorizing is a comfortable place to stay. Turn it on.';
  }
}

const pct = (x: number | undefined) => (x === undefined ? '0%' : `${Math.round(x * 100)}%`);

export default function App() {
  const [op, setOp] = useState<Op>('add');
  const [trainPct, setTrainPct] = useState(60);
  const [decay, setDecay] = useState(0.5);
  const [speed, setSpeed] = useState<Speed>('normal');
  const [seed, setSeed] = useState(1);
  const [metric, setMetric] = useState<'accuracy' | 'loss'>('accuracy');
  const [scale, setScale] = useState<'log' | 'linear'>('log');
  const [hover, setHover] = useState<{a: number; b: number} | null>(null);

  const config: RunConfig = useMemo(
    () => ({op, trainFrac: trainPct / 100, weightDecay: decay, seed}),
    // decay is sent live; it does not rebuild the run
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [op, trainPct, seed],
  );
  const {state, history, version, play, pause, jump, reset} = useTrainer(config, decay, SPEEDS[speed]);
  const {info, snap, running, memorizedAt, grokkedAt, phase, last} = state;
  const p = info?.p ?? 31;
  const sym = OP_SYMBOL[op];

  const gap = memorizedAt && grokkedAt ? Math.round((grokkedAt / memorizedAt) * 10) / 10 : null;
  const cleanCount = snap ? Array.from(snap.purity).filter(x => x >= CLEAN).length : 0;
  const solved = useMemo(() => {
    if (!info || !snap) return 0;
    let n = 0;
    for (let i = 0; i < p * p; i++) if (info.split[i] === 0 && snap.predictions[i] === info.answers[i]) n++;
    return n;
  }, [info, snap, p]);

  const toggle = () => (running ? pause() : play());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === ' ') {
        e.preventDefault();
        toggle();
      } else if (e.key === 'r' || e.key === 'R') reset();
      else if (e.key === 'd' || e.key === 'D') setDecay(d => (d === 0 ? 1 : 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const activeStep =
    phase === 'ready' || phase === 'memorizing' ? 0 : phase === 'memorized' || phase === 'stuck' ? 1 : phase === 'grokking' ? 2 : 3;

  const hoverText = (() => {
    if (!hover || !info) return 'Point at any square to read its equation.';
    const {a, b} = hover;
    const idx = a * p + b;
    const truth = info.answers[idx];
    const guess = snap?.predictions[idx];
    const seen = info.split[idx] === 1;
    return `${a} ${sym} ${b} = ${truth} (mod ${p}). Network says ${guess}. ${seen ? 'Seen in training.' : guess === truth ? 'Never seen, solved.' : 'Never seen.'}`;
  })();

  return (
    <Layout
      height="auto"
      contentWidth={1480}
      content={
        <LayoutContent role="main" padding={6} isScrollable={false}>
          <VStack gap={5}>
            {/* ============ HEADER ============ */}
            <HStack hAlign="between" vAlign="end" gap={6} wrap="wrap">
              <VStack gap={2} maxWidth={860}>
                <Text type="label" color="accent" className="kicker">
                  Live demo · modular arithmetic
                </Text>
                <Heading level={1} type="display-2">
                  Watching grokking happen
                </Heading>
                <Text type="large" color="secondary">
                  A small neural network learns clock arithmetic, <b>a {sym} b mod {p}</b>. It trains on {trainPct}% of the
                  table and never sees the rest. Watch it memorize first and understand much later.
                </Text>
              </VStack>
              <VStack gap={1} hAlign="end">
                <Text type="code" color="accent">
                  Yusuf Badar · Prattay Dey
                </Text>
                <Text type="supporting" color="secondary">
                  After Power et al., 2022
                </Text>
                <Link href="/slides/">Open the slides</Link>
              </VStack>
            </HStack>
            <Divider variant="strong" />

            <HStack gap={5} vAlign="start" wrap="wrap">
              {/* ============ CONTROLS ============ */}
              <VStack gap={4} width={320} className="rail">
                <Card padding={5}>
                  <VStack gap={4}>
                    <HStack gap={2}>
                      <StackItem size="fill">
                        <Button
                          label={running ? 'Pause' : snap && snap.step > 0 ? 'Resume' : 'Train'}
                          variant="primary"
                          size="lg"
                          width="100%"
                          isDisabled={snap?.done}
                          onClick={toggle}
                        />
                      </StackItem>
                      <Button label="Reset" size="lg" onClick={reset} />
                    </HStack>
                    <HStack gap={2}>
                      <StackItem size="fill">
                        <Button label="Skip 500 steps" variant="ghost" width="100%" onClick={() => jump(500)} isDisabled={snap?.done} />
                      </StackItem>
                      <Button label="New split" variant="ghost" onClick={() => setSeed(s => s + 1)} tooltip="Shuffle which equations are hidden" />
                    </HStack>

                    <VStack gap={2}>
                      <Text type="label">Speed</Text>
                      <SegmentedControl value={speed} onChange={v => setSpeed(v as Speed)} label="Speed" layout="fill">
                        <SegmentedControlItem value="slow" label="Slow" />
                        <SegmentedControlItem value="normal" label="Normal" />
                        <SegmentedControlItem value="fast" label="Fast" />
                      </SegmentedControl>
                    </VStack>

                    <Divider />

                    <VStack gap={2}>
                      <Text type="label">Rule to learn</Text>
                      <SegmentedControl value={op} onChange={v => setOp(v as Op)} label="Rule to learn" layout="fill">
                        <SegmentedControlItem value="add" label="a + b" />
                        <SegmentedControlItem value="sub" label="a − b" />
                        <SegmentedControlItem value="div" label="a ÷ b" />
                      </SegmentedControl>
                    </VStack>

                    <Slider
                      label="Training data"
                      description="Share of the table the network may see"
                      value={trainPct}
                      min={30}
                      max={80}
                      step={10}
                      valueDisplay="text"
                      formatValue={v => `${v}%`}
                      onChange={(v: number) => setTrainPct(v)}
                      marks={[{value: 30, label: '30'}, {value: 60, label: '60'}, {value: 80, label: '80'}]}
                    />

                    <Slider
                      label="Weight decay"
                      description="The paper's strongest trick. Change it mid-run."
                      value={decay}
                      min={0}
                      max={1.5}
                      step={0.25}
                      valueDisplay="text"
                      formatValue={v => (v === 0 ? 'off' : v.toFixed(2))}
                      onChange={(v: number) => setDecay(v)}
                      marks={[{value: 0, label: 'off'}, {value: 0.5, label: '0.5'}, {value: 1.5, label: '1.5'}]}
                    />

                    <HStack gap={3} wrap="wrap">
                      <HStack gap={1} vAlign="center">
                        <Kbd keys="Space" />
                        <Text type="supporting">train</Text>
                      </HStack>
                      <HStack gap={1} vAlign="center">
                        <Kbd keys="R" />
                        <Text type="supporting">reset</Text>
                      </HStack>
                      <HStack gap={1} vAlign="center">
                        <Kbd keys="D" />
                        <Text type="supporting">decay on/off</Text>
                      </HStack>
                    </HStack>
                  </VStack>
                </Card>

                <Card padding={5}>
                  <Grid columns={2} gap={4}>
                    <Readout label="Step" value={(snap?.step ?? 0).toLocaleString()} />
                    <Readout label="Weight size" value={snap ? snap.weightNorm.toFixed(1) : '0'} />
                    <Readout label="Seen" value={pct(last?.trainAcc)} />
                    <Readout label="Unseen" value={pct(last?.valAcc)} strong />
                  </Grid>
                </Card>
              </VStack>

              {/* ============ MAIN STAGE ============ */}
              <StackItem size="fill" className="stage-col">
                <VStack gap={4}>
                  <Card padding={5}>
                    <VStack gap={4}>
                      <HStack hAlign="between" vAlign="start" gap={4} wrap="wrap">
                        <VStack gap={1} maxWidth={760}>
                          <Text type="label" color="accent" className="kicker">
                            Accuracy on equations it has seen and has not seen
                          </Text>
                          <Heading level={2} type="display-3">
                            {story(phase, gap, info?.nTrain ?? 0, info?.nVal ?? 0)}
                          </Heading>
                        </VStack>
                        <HStack gap={2}>
                          <SegmentedControl value={metric} onChange={v => setMetric(v as 'accuracy' | 'loss')} label="Metric" size="sm">
                            <SegmentedControlItem value="accuracy" label="Accuracy" />
                            <SegmentedControlItem value="loss" label="Loss" />
                          </SegmentedControl>
                          <SegmentedControl value={scale} onChange={v => setScale(v as 'log' | 'linear')} label="Step axis" size="sm">
                            <SegmentedControlItem value="log" label="Log" />
                            <SegmentedControlItem value="linear" label="Linear" />
                          </SegmentedControl>
                        </HStack>
                      </HStack>
                      <Stepper activeStep={activeStep} label="Phases of grokking" density="compact">
                        <Step step={0} label="Memorize" description={memorizedAt ? `done at step ${memorizedAt}` : 'learn the seen table'} />
                        <Step step={1} label="Plateau" description="perfect on seen, guessing on unseen" />
                        <Step step={2} label="Grok" description={grokkedAt ? `99% unseen at step ${grokkedAt}` : 'the rule appears'} />
                      </Stepper>
                      <CurveChart
                        history={history}
                        version={version}
                        metric={metric}
                        scale={scale}
                        maxSteps={info?.maxSteps ?? 10000}
                        memorizedAt={memorizedAt}
                        grokkedAt={grokkedAt}
                        p={p}
                      />
                    </VStack>
                  </Card>

                  <Grid columns={{minWidth: 300, max: 3, repeat: 'fit'}} gap={4}>
                    <Card padding={5}>
                      <VStack gap={3}>
                        <Panel
                          kicker="01 · The table"
                          title={`${solved} of ${info?.nVal ?? 0} hidden answers solved`}
                          body="Each square is one equation. Faint squares were for training. Hidden ones turn solid when the network gets them right."
                        />
                        {info && (
                          <TableGrid
                            p={p}
                            split={info.split}
                            answers={info.answers}
                            predictions={snap?.predictions ?? null}
                            symbol={sym}
                            onHover={setHover}
                          />
                        )}
                        <Text type="code" size="xsm" color="accent">
                          {hoverText}
                        </Text>
                      </VStack>
                    </Card>

                    <Card padding={5}>
                      <VStack gap={3}>
                        <Panel
                          kicker="02 · Inside the network"
                          title={`${cleanCount} of ${info?.hidden ?? 64} neurons are clean waves`}
                          body="Each tile is one neuron's weights for the numbers 0 to 30. Memorizing looks like static. Understanding looks like waves."
                        />
                        <NeuronWall waves={snap?.waves ?? null} purity={snap?.purity ?? null} p={p} hidden={info?.hidden ?? 64} />
                      </VStack>
                    </Card>

                    <Card padding={5}>
                      <VStack gap={3}>
                        <Panel
                          kicker="03 · The hidden clock"
                          title="Where the network puts each number"
                          body={`Neurons that share one wave (frequency ${snap?.kStar ?? '·'}), drawn in 2D. After grokking the numbers sit on a circle, like the paper's Figure 3.`}
                        />
                        <ClockRing ring={snap?.ring ?? null} p={p} version={version} />
                      </VStack>
                    </Card>
                  </Grid>
                </VStack>
              </StackItem>
            </HStack>

            <Divider />
            <HStack hAlign="between" gap={4} wrap="wrap">
              <Text type="supporting" color="secondary">
                Model: one hidden layer of 64 neurons with a square activation, AdamW (learning rate 0.003), full batch, mod {p}. The
                paper used a small transformer and mod 97. This is the same experiment, shrunk to run in your browser.
              </Text>
              <Link href={PAPER_URL} target="_blank">
                Power, Burda, Edwards, Babuschkin, Misra (2022). Grokking. arXiv:2201.02177
              </Link>
            </HStack>
          </VStack>
        </LayoutContent>
      }
    />
  );
}

function Readout({label, value, strong}: {label: string; value: string; strong?: boolean}) {
  return (
    <VStack gap={1}>
      <Text type="label" color="secondary">
        {label}
      </Text>
      <Text type={strong ? 'display-2' : 'display-3'} hasTabularNumbers color="accent">
        {value}
      </Text>
    </VStack>
  );
}

function Panel({kicker, title, body}: {kicker: string; title: string; body: string}) {
  return (
    <VStack gap={1}>
      <Text type="label" color="accent" className="kicker">
        {kicker}
      </Text>
      <Heading level={3}>{title}</Heading>
      <Text type="supporting" color="secondary">
        {body}
      </Text>
    </VStack>
  );
}
