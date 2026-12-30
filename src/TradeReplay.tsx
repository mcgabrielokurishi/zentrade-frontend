import { useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCw, ShieldCheck } from 'lucide-react';

export type DemoSimulation = {
  runId: number;
  demo: true;
  symbol: string;
  direction: 'long' | 'short';
  entry: number;
  stop: number;
  target: number;
  riskAmount: number;
  illustrativePositionSize: number;
  scenarioWinRateAssumption: string;
  note: string;
};

type Outcome = 'target' | 'stop';

export default function TradeReplay({ simulation }: { simulation: DemoSimulation }) {
  const [outcome, setOutcome] = useState<Outcome>('target');
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [replayKey, setReplayKey] = useState(0);

  const entryY = 145;
  const upperY = 50;
  const lowerY = 240;
  const targetY = simulation.direction === 'long' ? upperY : lowerY;
  const stopY = simulation.direction === 'long' ? lowerY : upperY;
  const destinationY = outcome === 'target' ? targetY : stopY;
  const x = 48 + progress / 100 * 600;
  const t = progress / 100;
  const currentY = entryY + (destinationY - entryY) * t + Math.sin(t * Math.PI * 5) * 8 * Math.sin(Math.PI * t);
  const path = useMemo(() => Array.from({ length: 101 }, (_, index) => {
    const position = index / 100;
    const y = entryY + (destinationY - entryY) * position + Math.sin(position * Math.PI * 5) * 8 * Math.sin(Math.PI * position);
    return `${index === 0 ? 'M' : 'L'} ${48 + position * 600} ${y.toFixed(2)}`;
  }).join(' '), [destinationY]);

  useEffect(() => {
    if (!playing) return;
    let startedAt: number | undefined;
    let frame = 0;
    const startingProgress = progress;
    const animate = (now: number) => {
      if (startedAt === undefined) startedAt = now;
      const next = Math.min(100, startingProgress + (now - startedAt) / 5_000 * 100);
      setProgress(next);
      if (next >= 100) {
        setPlaying(false);
        return;
      }
      frame = window.requestAnimationFrame(animate);
    };
    frame = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frame);
  }, [outcome, playing, replayKey]);

  function chooseOutcome(next: Outcome) {
    setOutcome(next);
    setProgress(0);
    setPlaying(true);
    setReplayKey((value) => value + 1);
  }

  function togglePlayback() {
    if (progress >= 100) {
      setProgress(0);
      setPlaying(true);
    } else {
      setPlaying((current) => !current);
    }
  }

  const reached = progress >= 100;
  return <section className="trade-replay">
    <div className="trade-replay-heading">
      <div><p className="panel-kicker">DEMO PRICE PATH</p><h3>Trade replay · {simulation.symbol}</h3></div>
      <span className="demo-pill">SIMULATED</span>
    </div>
    <p className="trade-replay-disclaimer"><ShieldCheck size={13} /> Animated illustration only. No order is sent and no outcome is predicted.</p>
    <div className="trade-replay-controls" role="group" aria-label="Choose a simulated outcome">
      <button type="button" className={outcome === 'target' ? 'active profit' : ''} onClick={() => chooseOutcome('target')}>Profit-zone path</button>
      <button type="button" className={outcome === 'stop' ? 'active loss' : ''} onClick={() => chooseOutcome('stop')}>Stop-zone path</button>
      <button type="button" className="trade-replay-play" onClick={togglePlayback}>
        {reached ? <RotateCw size={14} /> : playing ? <Pause size={14} /> : <Play size={14} />}
        {reached ? 'Replay' : playing ? 'Pause' : 'Resume'}
      </button>
    </div>
    <div className="trade-replay-chart">
      <svg viewBox="0 0 760 280" role="img" aria-label={`Animated hypothetical ${simulation.direction} trade showing entry, take-profit and stop-loss zones`}>
        <defs>
          <clipPath id="trade-replay-progress"><rect x="48" y="24" width={Math.max(0, progress / 100 * 600)} height="230" /></clipPath>
        </defs>
        {[50, 97.5, 145, 192.5, 240].map((y) => <line key={y} x1="48" x2="648" y1={y} y2={y} className="trade-replay-grid" />)}
        <rect x="48" y={Math.min(entryY, targetY)} width="600" height={Math.abs(entryY - targetY)} className="trade-profit-zone" />
        <rect x="48" y={Math.min(entryY, stopY)} width="600" height={Math.abs(entryY - stopY)} className="trade-loss-zone" />
        <line x1="48" x2="648" y1={targetY} y2={targetY} className="trade-target-line" />
        <line x1="48" x2="648" y1={entryY} y2={entryY} className="trade-entry-line" />
        <line x1="48" x2="648" y1={stopY} y2={stopY} className="trade-stop-line" />
        <path d={path} clipPath="url(#trade-replay-progress)" className="trade-replay-path" />
        <circle cx={x} cy={currentY} r="5" className="trade-replay-cursor" />
        <text x="660" y={targetY - 5} className="trade-level-label profit">TP {formatPrice(simulation.target)}</text>
        <text x="660" y={entryY - 6} className="trade-level-label entry">ENTRY {formatPrice(simulation.entry)}</text>
        <text x="660" y={stopY + 13} className="trade-level-label loss">SL {formatPrice(simulation.stop)}</text>
        <text x="48" y="270" className="trade-time-label">Entry</text>
        <text x="648" y="270" textAnchor="end" className="trade-time-label">{reached ? `Demo ${outcome === 'target' ? 'target' : 'stop'} reached` : `${Math.round(progress)}% replayed`}</text>
      </svg>
    </div>
    <div className="trade-replay-summary">
      <span><i className="profit" /> Potential-profit zone <b>{formatPrice(simulation.target)}</b></span>
      <span><i className="loss" /> Risk zone <b>{formatPrice(simulation.stop)}</b></span>
      <span>Risk amount <b>${simulation.riskAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</b></span>
    </div>
  </section>;
}

function formatPrice(value: number): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: 5 });
}
