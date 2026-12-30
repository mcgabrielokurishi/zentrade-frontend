import { useEffect, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  createChart,
  HistogramSeries,
} from 'lightweight-charts';
import type { IChartApi, ISeriesApi, UTCTimestamp } from 'lightweight-charts';
import { post } from './api';

export type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
};

export type EconomicEvent = {
  id: string;
  eventAt: string;
  sourceTimeZone: string | null;
  country: string | null;
  currency: string | null;
  affectedCurrencies: string[];
  affectedMarkets: string[];
  event: string;
  impact: string;
  actual: string | null;
  forecast: string | null;
  previous: string | null;
};

export type ChartPayload = {
  symbol: string;
  tf: string;
  candles: Candle[];
  volume: Array<{ time: number; value: number; color: string }>;
  overlays: {
    zones: Array<{ id: string; top: number; bottom: number; color: string; label: string; status: string }>;
    lines: Array<{
      name: string;
      color: string;
      width: number;
      style: string;
      data: Array<{ time: number; value: number }>;
    }>;
    markers: Array<{
      time: number;
      position: 'aboveBar' | 'belowBar' | 'inBar';
      shape: 'circle' | 'square' | 'arrowUp' | 'arrowDown';
      color: string;
      text: string;
    }>;
  };
  summary: { trend: string; atr: number; last_close: number };
  provenance: Record<string, unknown>;
  attribution: string;
  economicEvents?: EconomicEvent[];
};

type AnnotationTool = 'rectangle' | 'horizontal-line' | 'trendline' | 'label';
type AnnotationPoint = { time: number; price: number };
type ChartAnnotation = {
  id: string;
  tool: AnnotationTool;
  start: AnnotationPoint;
  end?: AnnotationPoint;
  text?: string;
};
type RenderedAnnotation = ChartAnnotation & { x1: number; y1: number; x2: number; y2: number };
type ChartExplanation = { as_of: number; text: string; lookahead: boolean };
type RiskRewardLevels = {
  entry: number | null;
  stop: number | null;
  target: number | null;
  direction: 'long' | 'short';
};
type Props = {
  data: ChartPayload | null;
  loading: boolean;
  dark?: boolean;
  height?: number;
  riskReward?: RiskRewardLevels;
  onRiskRewardLevelsChange?: (levels: { entry: number; stop: number; target: number }) => void;
};

const TOOLS: Array<{ id: AnnotationTool; label: string }> = [
  { id: 'rectangle', label: 'Rectangle' },
  { id: 'horizontal-line', label: 'Horizontal line' },
  { id: 'trendline', label: 'Trendline' },
  { id: 'label', label: 'Label' },
];

export default function ChartPanel({
  data,
  loading,
  dark = false,
  height = 390,
  riskReward,
  onRiskRewardLevelsChange,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const activeToolRef = useRef<AnnotationTool | null>(null);
  const pendingPointRef = useRef<AnnotationPoint | null>(null);
  const riskRewardRef = useRef(riskReward);
  const riskRewardChangeRef = useRef(onRiskRewardLevelsChange);
  const riskRewardDrawingRef = useRef(false);
  const pendingRiskRewardRef = useRef<number[]>([]);
  const [annotations, setAnnotations] = useState<ChartAnnotation[]>([]);
  const [activeTool, setActiveTool] = useState<AnnotationTool | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rendered, setRendered] = useState<RenderedAnnotation[]>([]);
  const [explanation, setExplanation] = useState<ChartExplanation | null>(null);
  const [explanationError, setExplanationError] = useState('');
  const [explaining, setExplaining] = useState(false);
  const [coordinateVersion, setCoordinateVersion] = useState(0);
  const [riskRewardVisible, setRiskRewardVisible] = useState(false);
  const [riskRewardDrawing, setRiskRewardDrawing] = useState(false);
  const [riskRewardDrawStep, setRiskRewardDrawStep] = useState(0);
  const [riskRewardError, setRiskRewardError] = useState('');
  const [renderedRiskReward, setRenderedRiskReward] = useState<{
    entryY: number;
    stopY: number;
    targetY: number;
    width: number;
  } | null>(null);
  const validRiskReward = Boolean(riskReward
    && riskReward.entry !== null && Number.isFinite(riskReward.entry)
    && riskReward.stop !== null && Number.isFinite(riskReward.stop)
    && riskReward.target !== null && Number.isFinite(riskReward.target)
    && (riskReward.direction === 'long'
      ? riskReward.stop < riskReward.entry && riskReward.entry < riskReward.target
      : riskReward.target < riskReward.entry && riskReward.entry < riskReward.stop));

  riskRewardRef.current = riskReward;
  riskRewardChangeRef.current = onRiskRewardLevelsChange;

  useEffect(() => {
    if (!validRiskReward) {
      setRiskRewardVisible(false);
      setRenderedRiskReward(null);
    }
  }, [validRiskReward]);

  function cancelRiskRewardDrawing() {
    riskRewardDrawingRef.current = false;
    pendingRiskRewardRef.current = [];
    setRiskRewardDrawing(false);
    setRiskRewardDrawStep(0);
  }

  useEffect(() => {
    activeToolRef.current = activeTool;
    pendingPointRef.current = null;
  }, [activeTool]);

  useEffect(() => {
    const element = container.current;
    if (!element || !data?.candles?.length) return;

    const chart = createChart(element, {
      autoSize: true,
      height,
      layout: {
        background: { type: ColorType.Solid, color: dark ? '#111820' : '#ffffff' },
        textColor: dark ? '#9AA6B2' : '#7d8983',
        fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
      },
      grid: {
        vertLines: { color: dark ? '#26313D' : '#f0f3f1' },
        horzLines: { color: dark ? '#26313D' : '#f0f3f1' },
      },
      rightPriceScale: { borderColor: dark ? '#293541' : '#e8eeea' },
      timeScale: { borderColor: dark ? '#293541' : '#e8eeea', timeVisible: true, secondsVisible: false },
      crosshair: { vertLine: { color: dark ? '#788898' : '#9da9a3' }, horzLine: { color: dark ? '#788898' : '#9da9a3' } },
    });

    const candles = chart.addSeries(CandlestickSeries, {
      upColor: '#10b981',
      downColor: '#f05b62',
      wickUpColor: '#10b981',
      wickDownColor: '#f05b62',
      borderVisible: false,
      priceLineColor: '#10b981',
    });
    candles.setData(data.candles.map((candle) => ({ ...candle, time: candle.time as UTCTimestamp })));

    if (data.volume.length > 0) {
      const volume = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: '',
      });
      volume.priceScale().applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
      volume.setData(data.volume.map((item) => ({ ...item, time: item.time as UTCTimestamp })));
    }

    chartRef.current = chart;
    candleSeriesRef.current = candles;
    chart.timeScale().fitContent();

    const redraw = () => setCoordinateVersion((version) => version + 1);
    chart.timeScale().subscribeVisibleLogicalRangeChange(redraw);
    chart.subscribeCrosshairMove(redraw);
    window.addEventListener('resize', redraw);

    chart.subscribeClick((param) => {
      if (riskRewardDrawingRef.current && param.point) {
        const price = candles.coordinateToPrice(param.point.y);
        if (price === null || !Number.isFinite(price)) return;
        const points = [...pendingRiskRewardRef.current, price];
        pendingRiskRewardRef.current = points;
        setRiskRewardDrawStep(points.length);
        if (points.length < 3) return;

        const [entry, stop, target] = points;
        const direction = riskRewardRef.current?.direction ?? 'long';
        const valid = direction === 'long'
          ? stop < entry && entry < target
          : target < entry && entry < stop;
        cancelRiskRewardDrawing();
        if (!valid) {
          setRiskRewardError(direction === 'long'
            ? 'For a long setup, place stop below entry and target above entry.'
            : 'For a short setup, place target below entry and stop above entry.');
          return;
        }
        setRiskRewardError('');
        riskRewardChangeRef.current?.({ entry, stop, target });
        setRiskRewardVisible(true);
        return;
      }

      const tool = activeToolRef.current;
      if (!tool || !param.point) return;
      const time = chart.timeScale().coordinateToTime(param.point.x);
      const price = candles.coordinateToPrice(param.point.y);
      if (typeof time !== 'number' || price === null || !Number.isFinite(price)) return;
      const point = { time, price };

      if (tool === 'horizontal-line') {
        setAnnotations((current) => [...current, { id: crypto.randomUUID(), tool, start: point }]);
        setActiveTool(null);
        return;
      }

      if (tool === 'label') {
        const text = window.prompt('Annotation label');
        if (text?.trim()) setAnnotations((current) => [...current, { id: crypto.randomUUID(), tool, start: point, text: text.trim() }]);
        setActiveTool(null);
        return;
      }

      if (!pendingPointRef.current) {
        pendingPointRef.current = point;
        return;
      }
      setAnnotations((current) => [...current, {
        id: crypto.randomUUID(),
        tool,
        start: pendingPointRef.current!,
        end: point,
      }]);
      pendingPointRef.current = null;
      setActiveTool(null);
    });

    return () => {
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(redraw);
      chart.unsubscribeCrosshairMove(redraw);
      window.removeEventListener('resize', redraw);
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      setRendered([]);
    };
  }, [data, dark, height]);

  useEffect(() => {
    const chart = chartRef.current;
    const series = candleSeriesRef.current;
    if (!riskRewardVisible || !validRiskReward || !riskReward || !chart || !series || !container.current) {
      setRenderedRiskReward(null);
      return;
    }
    const entryY = series.priceToCoordinate(riskReward.entry!);
    const stopY = series.priceToCoordinate(riskReward.stop!);
    const targetY = series.priceToCoordinate(riskReward.target!);
    if (entryY === null || stopY === null || targetY === null) {
      setRenderedRiskReward(null);
      return;
    }
    setRenderedRiskReward({
      entryY,
      stopY,
      targetY,
      width: chart.timeScale().width(),
    });
  }, [riskReward, riskRewardVisible, validRiskReward, data, coordinateVersion]);

  useEffect(() => {
    const chart = chartRef.current;
    const series = candleSeriesRef.current;
    if (!chart || !series || !container.current) {
      setRendered([]);
      return;
    }
    const timeScale = chart.timeScale();
    const items = annotations.flatMap((annotation) => {
      const x1 = annotation.tool === 'horizontal-line'
        ? 0
        : timeScale.timeToCoordinate(annotation.start.time as UTCTimestamp);
      const y1 = series.priceToCoordinate(annotation.start.price);
      const x2 = annotation.tool === 'horizontal-line'
        ? timeScale.width()
        : annotation.end ? timeScale.timeToCoordinate(annotation.end.time as UTCTimestamp) : null;
      const y2 = annotation.tool === 'horizontal-line'
        ? y1
        : annotation.end ? series.priceToCoordinate(annotation.end.price) : null;
      if (x1 === null || y1 === null || x2 === null || y2 === null) return [];
      return [{ ...annotation, x1, y1, x2, y2 }];
    });
    setRendered(items);
  }, [annotations, data, dark, explanation, selectedId, coordinateVersion]);

  useEffect(() => {
    if (!selectedId) {
      setExplanation(null);
      setExplanationError('');
      return;
    }
    const annotation = annotations.find((item) => item.id === selectedId);
    if (!annotation || !data) return;
    if (data.provenance.demo === true) {
      setExplanation(null);
      setExplanationError('TAE explanations require live chart data; demo candles are not analyzed.');
      return;
    }

    let active = true;
    const asOf = annotation.end?.time ?? annotation.start.time;
    const detail = annotation.end
      ? `${annotation.tool} from ${annotation.start.time} at ${annotation.start.price} to ${annotation.end.time} at ${annotation.end.price}`
      : `${annotation.tool} at ${annotation.start.time} and price ${annotation.start.price}${annotation.text ? `, label: ${annotation.text}` : ''}`;
    setExplaining(true);
    setExplanation(null);
    setExplanationError('');
    post<ChartExplanation>('/v1/chart/explain', {
      symbol: data.symbol,
      tf: data.tf,
      to: asOf,
      question: `Explain the chart context around this user-drawn annotation. Annotation: ${detail}. Only refer to computed chart facts; do not treat the drawing as a detected pattern or signal.`,
    })
      .then((result) => {
        if (active) setExplanation(result);
      })
      .catch((cause: unknown) => {
        if (active) setExplanationError(cause instanceof Error ? cause.message : 'Could not load the TAE explanation.');
      })
      .finally(() => {
        if (active) setExplaining(false);
      });
    return () => { active = false; };
  }, [selectedId, annotations, data]);

  const selected = annotations.find((annotation) => annotation.id === selectedId);

  function chooseTool(tool: AnnotationTool) {
    cancelRiskRewardDrawing();
    setActiveTool((current) => current === tool ? null : tool);
    setSelectedId(null);
    setExplanation(null);
    setExplanationError('');
  }

  function removeSelected() {
    if (!selectedId) return;
    setAnnotations((current) => current.filter((annotation) => annotation.id !== selectedId));
    setSelectedId(null);
  }

  return (
    <div className="chart-panel-root">
      <div className={`chart-container ${dark ? 'dark-chart-container' : ''}`} style={{ height, minHeight: height }}>
      <div className="chart-annotation-toolbar" role="toolbar" aria-label="Chart annotation tools">
        {riskReward && <button
          type="button"
          className={riskRewardVisible || riskRewardDrawing ? 'active' : ''}
          aria-pressed={riskRewardVisible || riskRewardDrawing}
          title={validRiskReward ? 'Show or hide the user-entered risk and reward levels' : 'Click the chart three times to place entry, stop-loss, and take-profit'}
          onClick={() => {
            if (riskRewardDrawing) {
              cancelRiskRewardDrawing();
              setRiskRewardError('');
              return;
            }
            if (!validRiskReward) {
              activeToolRef.current = null;
              pendingPointRef.current = null;
              setActiveTool(null);
              pendingRiskRewardRef.current = [];
              riskRewardDrawingRef.current = true;
              setRiskRewardDrawing(true);
              setRiskRewardDrawStep(0);
              setRiskRewardError('');
              return;
            }
            setRiskRewardVisible((visible) => !visible);
          }}
        >
          Risk/reward
        </button>}
        {TOOLS.map((tool) => (
          <button
            type="button"
            key={tool.id}
            className={activeTool === tool.id ? 'active' : ''}
            aria-pressed={activeTool === tool.id}
            onClick={() => chooseTool(tool.id)}
          >
            {tool.label}
          </button>
        ))}
        {selected && <button type="button" className="annotation-remove" onClick={removeSelected}>Delete selected</button>}
        <span>{activeTool
          ? activeTool === 'label' || activeTool === 'horizontal-line' ? 'Click the chart to place' : 'Click two chart points to draw'
          : riskRewardDrawing ? `Click chart to place ${riskRewardDrawStep === 0 ? 'entry' : riskRewardDrawStep === 1 ? 'stop-loss' : 'take-profit'}`
            : riskRewardError || (riskRewardVisible ? 'Risk/reward uses your entered levels'
              : riskReward && !validRiskReward ? 'Click Risk/reward, then place entry, stop and target on the chart'
                : 'Select a tool to annotate')}
        </span>
      </div>
      {loading && <div className="chart-loading"><span className="spinner" /> Preparing chart…</div>}
      {!loading && !data?.candles?.length && <div className="chart-empty">Chart data is currently unavailable.</div>}
      <div ref={container} className="chart-canvas" aria-label="Candlestick market chart" />
      {Boolean(data?.candles?.length) && (
        <svg
          className="chart-annotations"
          aria-label="User chart annotations"
          width={container.current?.clientWidth ?? 500}
          height={container.current?.clientHeight ?? height - 34}
          viewBox={`0 0 ${container.current?.clientWidth ?? 500} ${container.current?.clientHeight ?? height - 34}`}
        >
          {renderedRiskReward && riskReward && (
            <g className="chart-risk-reward" pointerEvents="none">
              <rect
                x={0}
                y={Math.min(renderedRiskReward.entryY, renderedRiskReward.targetY)}
                width={renderedRiskReward.width}
                height={Math.abs(renderedRiskReward.entryY - renderedRiskReward.targetY)}
                fill="#10b981"
                fillOpacity="0.13"
              />
              <rect
                x={0}
                y={Math.min(renderedRiskReward.entryY, renderedRiskReward.stopY)}
                width={renderedRiskReward.width}
                height={Math.abs(renderedRiskReward.entryY - renderedRiskReward.stopY)}
                fill="#ef4444"
                fillOpacity="0.13"
              />
              <line x1={0} y1={renderedRiskReward.entryY} x2={renderedRiskReward.width} y2={renderedRiskReward.entryY} stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="6 3" />
              <line x1={0} y1={renderedRiskReward.targetY} x2={renderedRiskReward.width} y2={renderedRiskReward.targetY} stroke="#10b981" strokeWidth="1" strokeDasharray="4 3" />
              <line x1={0} y1={renderedRiskReward.stopY} x2={renderedRiskReward.width} y2={renderedRiskReward.stopY} stroke="#ef4444" strokeWidth="1" strokeDasharray="4 3" />
              <text x="8" y={Math.min(renderedRiskReward.entryY, renderedRiskReward.targetY) + 14} fill="#047857" fontSize="11" fontWeight="700" stroke={dark ? '#111820' : '#ffffff'} strokeWidth="3" paintOrder="stroke">
                Reward · Target {riskReward.target}
              </text>
              <text x="8" y={Math.min(renderedRiskReward.entryY, renderedRiskReward.stopY) + 14} fill="#b91c1c" fontSize="11" fontWeight="700" stroke={dark ? '#111820' : '#ffffff'} strokeWidth="3" paintOrder="stroke">
                Risk · Stop {riskReward.stop}
              </text>
              <text x="8" y={renderedRiskReward.entryY - 5} fill="#b45309" fontSize="11" fontWeight="700" stroke={dark ? '#111820' : '#ffffff'} strokeWidth="3" paintOrder="stroke">
                Entry {riskReward.entry}
              </text>
            </g>
          )}
          {rendered.map((annotation) => {
            const selectedAnnotation = annotation.id === selectedId;
            const color = selectedAnnotation ? '#08a878' : '#f0a629';
            const pick = (event: React.MouseEvent<SVGElement>) => {
              event.stopPropagation();
              setSelectedId(annotation.id);
              setActiveTool(null);
            };
            if (annotation.tool === 'rectangle') {
              return <rect key={annotation.id} x={Math.min(annotation.x1, annotation.x2)} y={Math.min(annotation.y1, annotation.y2)} width={Math.max(2, Math.abs(annotation.x2 - annotation.x1))} height={Math.max(2, Math.abs(annotation.y2 - annotation.y1))} fill={selectedAnnotation ? '#08a87820' : '#f0a62920'} stroke={color} strokeWidth={selectedAnnotation ? 2 : 1.5} pointerEvents="all" onClick={pick} />;
            }
            if (annotation.tool === 'horizontal-line' || annotation.tool === 'trendline') {
              return <line key={annotation.id} x1={annotation.x1} y1={annotation.y1} x2={annotation.x2} y2={annotation.y2} stroke={color} strokeWidth={selectedAnnotation ? 2.5 : 1.5} strokeDasharray={annotation.tool === 'horizontal-line' ? '5 3' : undefined} pointerEvents="stroke" onClick={pick} />;
            }
            return <text key={annotation.id} x={annotation.x1 + 4} y={annotation.y1 - 5} fill={color} stroke={dark ? '#111820' : '#ffffff'} strokeWidth="3" paintOrder="stroke" fontSize="12" fontWeight="700" pointerEvents="all" onClick={pick}>{annotation.text}</text>;
          })}
        </svg>
      )}
      </div>
      {selected && (
        <section className="chart-annotation-explanation" aria-live="polite">
          <strong>{selected.tool.replace('-', ' ')} · {selected.text ?? `${selected.start.price.toPrecision(7)} at ${new Date(selected.start.time * 1000).toLocaleString()}`}</strong>
          {explaining && <span className="annotation-explanation-status"><span className="spinner" /> Checking TAE facts for this chart time…</span>}
          {explanationError && <p role="alert">{explanationError}</p>}
          {explanation && <p>{explanation.text}<small>Analysis as of {new Date(explanation.as_of * 1000).toLocaleString()}{explanation.lookahead ? ' · lookahead warning' : ' · no later candles used'}.</small></p>}
        </section>
      )}
    </div>
  );
}
