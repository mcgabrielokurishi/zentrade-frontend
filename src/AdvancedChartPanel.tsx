import { useEffect, useRef, useState } from 'react';
import type {
  Bar,
  ChartingLibraryWidgetOptions,
  CrossHairMovedEventParams,
  DatafeedConfiguration,
  EntityId,
  IBasicDataFeed,
  IChartingLibraryWidget,
  LibrarySymbolInfo,
  ResolutionString,
  SearchSymbolResultItem,
} from '../../charting_library-master/charting_library/charting_library';
import { post } from './api';
import type { ChartPayload } from './ChartPanel';

type SubscribeBarsCallback = (bar: Bar) => void;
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

type ChartExplanation = { as_of: number; text: string; lookahead: boolean };
type MLEvaluation = {
  symbol: string;
  timeframe: string;
  source: string;
  as_of: number;
  horizon_bars: number;
  split: { train_samples: number; test_samples: number };
  test: {
    directional_accuracy: number;
    brier_score_direction_only: number;
    majority_baseline_accuracy: number;
  };
  experimental: boolean;
  trading_signal: boolean;
  warning: string;
};
type ChartWidgetConstructor = new (options: ChartingLibraryWidgetOptions) => IChartingLibraryWidget;

declare global {
  interface Window {
    TradingView?: { widget: ChartWidgetConstructor };
  }
}

const RESOLUTION_BY_TIMEFRAME: Record<string, string> = {
  '1m': '1',
  '5m': '5',
  '15m': '15',
  '30m': '30',
  '1h': '60',
  '4h': '240',
  '1d': '1D',
  '1w': '1W',
};

function asResolutionString(value: string): ResolutionString {
  return value as ResolutionString;
}

const SUPPORTED_RESOLUTIONS = Object.values(RESOLUTION_BY_TIMEFRAME).map(asResolutionString);

let chartLibraryPromise: Promise<void> | null = null;

function loadChartLibrary(): Promise<void> {
  if (window.TradingView) return Promise.resolve();
  if (chartLibraryPromise) return chartLibraryPromise;

  chartLibraryPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/charting_library/charting_library.standalone.js';
    script.async = true;
    script.onload = () => {
      if (window.TradingView) resolve();
      else {
        chartLibraryPromise = null;
        reject(new Error('Advanced Charts loaded without its widget API.'));
      }
    };
    script.onerror = () => {
      chartLibraryPromise = null;
      reject(new Error('Could not load the Advanced Charts library assets.'));
    };
    document.head.append(script);
  });
  return chartLibraryPromise;
}

function resolutionForTimeframe(timeframe: string): ResolutionString {
  const resolution = RESOLUTION_BY_TIMEFRAME[timeframe];
  if (!resolution) throw new Error(`Unsupported chart timeframe: ${timeframe}`);
  return asResolutionString(resolution);
}

function timeframeForResolution(resolution: string): string | undefined {
  return Object.entries(RESOLUTION_BY_TIMEFRAME).find(([, value]) => value === resolution)?.[0];
}

function symbolType(symbol: string): string {
  if (symbol === 'BTCUSD' || symbol === 'ETHUSD') return 'crypto';
  if (symbol === 'XAUUSD' || symbol === 'XAGUSD' || symbol === 'WTI') return 'commodity';
  if (symbol === 'US500') return 'index';
  if (symbol.length <= 5) return 'stock';
  return 'forex';
}

function priceScale(symbol: string): number {
  return symbolType(symbol) === 'forex' ? 100_000 : 100;
}

function toDatafeedBar(candle: ChartPayload['candles'][number], volume: number | undefined): Bar {
  return {
    time: candle.time * 1000,
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close,
    ...(volume === undefined ? {} : { volume }),
  };
}

function createDatafeed(
  dataRef: { current: ChartPayload | null },
  subscribers: Map<string, SubscribeBarsCallback>,
): IBasicDataFeed {
  const currentSymbol = () => dataRef.current?.symbol ?? '';

  return {
    onReady: (callback: (configuration: DatafeedConfiguration) => void) => {
      window.setTimeout(() => callback({
        supported_resolutions: SUPPORTED_RESOLUTIONS,
        supports_marks: false,
        supports_timescale_marks: false,
      }), 0);
    },
    searchSymbols: (
      userInput: string,
      _exchange: string,
      _symbolType: string,
      onResult: (items: SearchSymbolResultItem[]) => void,
    ) => {
      const symbol = currentSymbol();
      const matches = !userInput || symbol.toLowerCase().includes(userInput.toLowerCase());
      window.setTimeout(() => onResult(matches ? [{
        symbol,
        ticker: symbol,
        description: symbol,
        exchange: 'ZenTrade',
        type: symbolType(symbol),
      }] : []), 0);
    },
    resolveSymbol: (
      symbolName: string,
      onResolve: (symbolInfo: LibrarySymbolInfo) => void,
      onError: (message: string) => void,
    ) => {
      const symbol = symbolName.split(':').at(-1) ?? symbolName;
      const data = dataRef.current;
      if (!data || symbol.toUpperCase() !== data.symbol.toUpperCase()) {
        window.setTimeout(() => onError(`Symbol ${symbolName} is not in the current market snapshot.`), 0);
        return;
      }
      const info: LibrarySymbolInfo = {
        name: data.symbol,
        ticker: data.symbol,
        description: data.symbol,
        type: symbolType(data.symbol),
        session: '24x7',
        timezone: 'Etc/UTC',
        exchange: 'ZenTrade',
        listed_exchange: 'ZenTrade',
        minmov: 1,
        pricescale: priceScale(data.symbol),
        format: 'price',
        has_intraday: true,
        has_daily: true,
        has_weekly_and_monthly: true,
        supported_resolutions: [resolutionForTimeframe(data.tf)],
        volume_precision: 2,
        data_status: 'streaming',
      };
      window.setTimeout(() => onResolve(info), 0);
    },
    getBars: (
      symbolInfo,
      resolution,
      period,
      onResult,
      onError,
    ) => {
      const data = dataRef.current;
      const timeframe = timeframeForResolution(resolution);
      if (!data || symbolInfo.name !== data.symbol || timeframe !== data.tf) {
        window.setTimeout(() => onError('The chart data does not match the selected symbol and timeframe.'), 0);
        return;
      }
      const volumes = new Map(data.volume.map((item) => [item.time, item.value]));
      const bars = data.candles
        .filter((candle) => candle.time >= period.from && candle.time < period.to)
        .map((candle) => toDatafeedBar(candle, volumes.get(candle.time)));
      window.setTimeout(() => onResult(bars, { noData: bars.length === 0 }), 0);
    },
    subscribeBars: (
      _symbolInfo,
      _resolution,
      onTick,
      listenerGuid,
    ) => {
      subscribers.set(listenerGuid, onTick);
    },
    unsubscribeBars: (listenerGuid) => {
      subscribers.delete(listenerGuid);
    },
  };
}

function isValidRiskReward(levels: RiskRewardLevels | undefined): levels is RiskRewardLevels & {
  entry: number;
  stop: number;
  target: number;
} {
  if (!levels || levels.entry === null || levels.stop === null || levels.target === null
    || ![levels.entry, levels.stop, levels.target].every(Number.isFinite)) return false;
  return levels.direction === 'long'
    ? levels.stop < levels.entry && levels.entry < levels.target
    : levels.target < levels.entry && levels.entry < levels.stop;
}

export default function AdvancedChartPanel({
  data,
  loading,
  dark = false,
  height = 500,
  riskReward,
  onRiskRewardLevelsChange,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<IChartingLibraryWidget | null>(null);
  const dataRef = useRef(data);
  const riskRewardRef = useRef(riskReward);
  const riskRewardChangeRef = useRef(onRiskRewardLevelsChange);
  const riskRewardDrawingRef = useRef(false);
  const subscribersRef = useRef(new Map<string, SubscribeBarsCallback>());
  const crosshairRef = useRef<CrossHairMovedEventParams | null>(null);
  const overlayIdsRef = useRef<EntityId[]>([]);
  const pendingRiskPricesRef = useRef<number[]>([]);
  const [widgetReady, setWidgetReady] = useState(false);
  const [loadingError, setLoadingError] = useState('');
  const [overlayError, setOverlayError] = useState('');
  const [riskRewardDrawing, setRiskRewardDrawing] = useState(false);
  const [riskRewardStep, setRiskRewardStep] = useState(0);
  const [riskRewardError, setRiskRewardError] = useState('');
  const [crosshairPrice, setCrosshairPrice] = useState<number | null>(null);
  const [explanation, setExplanation] = useState<ChartExplanation | null>(null);
  const [explanationError, setExplanationError] = useState('');
  const [explaining, setExplaining] = useState(false);
  const [mlEvaluation, setMlEvaluation] = useState<MLEvaluation | null>(null);
  const [mlError, setMlError] = useState('');
  const [evaluatingMl, setEvaluatingMl] = useState(false);

  dataRef.current = data;
  riskRewardRef.current = riskReward;
  riskRewardChangeRef.current = onRiskRewardLevelsChange;

  useEffect(() => {
    const element = container.current;
    if (!element || !data?.candles.length) return;

    let cancelled = false;
    let widget: IChartingLibraryWidget | null = null;
    const subscribers = subscribersRef.current;
    setLoadingError('');
    setOverlayError('');

    void loadChartLibrary()
      .then(() => {
        if (cancelled || !container.current) return;
        const ChartWidget = window.TradingView?.widget;
        if (!ChartWidget) throw new Error('The Advanced Charts widget API is unavailable.');

        const options: ChartingLibraryWidgetOptions = {
          container: container.current,
          symbol: data.symbol,
          interval: resolutionForTimeframe(data.tf),
          datafeed: createDatafeed(dataRef, subscribers),
          library_path: '/charting_library/',
          autosize: true,
          timezone: 'Etc/UTC',
          locale: 'en',
          theme: dark ? 'dark' : 'light',
          disabled_features: [
            'use_localstorage_for_settings',
            'header_symbol_search',
            'header_resolutions',
          ],
          enabled_features: ['study_templates'],
          overrides: {
            'paneProperties.background': dark ? '#111820' : '#ffffff',
            'paneProperties.backgroundType': 'solid',
            'paneProperties.vertGridProperties.color': dark ? '#26313D' : '#f0f3f1',
            'paneProperties.horzGridProperties.color': dark ? '#26313D' : '#f0f3f1',
            'scalesProperties.textColor': dark ? '#9AA6B2' : '#7d8983',
            'mainSeriesProperties.candleStyle.upColor': '#10b981',
            'mainSeriesProperties.candleStyle.downColor': '#f05b62',
            'mainSeriesProperties.candleStyle.wickUpColor': '#10b981',
            'mainSeriesProperties.candleStyle.wickDownColor': '#f05b62',
            'mainSeriesProperties.candleStyle.borderUpColor': '#10b981',
            'mainSeriesProperties.candleStyle.borderDownColor': '#f05b62',
          },
        };
        widget = new ChartWidget(options);
        widgetRef.current = widget;
        widget.onChartReady(() => {
          if (cancelled || !widget) return;
          setWidgetReady(true);
          const crosshair = widget.activeChart().crossHairMoved();
          crosshair.subscribe(null, (event) => {
            if (!Number.isFinite(event.price)) return;
            crosshairRef.current = event;
            setCrosshairPrice(event.price);
          });
          widget.subscribe('mouse_up', () => {
            if (!riskRewardDrawingRef.current) return;
            const price = crosshairRef.current?.price;
            if (price === undefined || !Number.isFinite(price)) {
              setRiskRewardError('Move the chart crosshair onto a candle before placing a level.');
              return;
            }
            const points = [...pendingRiskPricesRef.current, price];
            pendingRiskPricesRef.current = points;
            setRiskRewardStep(points.length);
            if (points.length < 3) return;

            const [entry, stop, target] = points;
            const direction = riskRewardRef.current?.direction ?? 'long';
            const valid = direction === 'long'
              ? stop < entry && entry < target
              : target < entry && entry < stop;
            pendingRiskPricesRef.current = [];
            riskRewardDrawingRef.current = false;
            setRiskRewardDrawing(false);
            setRiskRewardStep(0);
            if (!valid) {
              setRiskRewardError(direction === 'long'
                ? 'For a long setup, stop must be below entry and target above entry.'
                : 'For a short setup, target must be below entry and stop above entry.');
              return;
            }
            setRiskRewardError('');
            riskRewardChangeRef.current?.({ entry, stop, target });
          });
        });
      })
      .catch((cause: unknown) => {
        if (!cancelled) setLoadingError(cause instanceof Error ? cause.message : 'Could not initialize Advanced Charts.');
      });

    return () => {
      cancelled = true;
      riskRewardDrawingRef.current = false;
      pendingRiskPricesRef.current = [];
      subscribers.clear();
      widget?.remove();
      if (widgetRef.current === widget) widgetRef.current = null;
      setWidgetReady(false);
      setCrosshairPrice(null);
      crosshairRef.current = null;
      overlayIdsRef.current = [];
    };
  }, [data?.symbol, data?.tf, dark]);

  useEffect(() => {
    if (!data || !widgetReady) return;
    const candle = data.candles.at(-1);
    if (!candle) return;
    const volume = data.volume.find((item) => item.time === candle.time)?.value;
    const bar = toDatafeedBar(candle, volume);
    subscribersRef.current.forEach((subscriber) => subscriber(bar));
  }, [data, widgetReady]);

  useEffect(() => {
    const widget = widgetRef.current;
    if (!widget || !data || !widgetReady) return;
    let active = true;
    const chart = widget.activeChart();
    const createdIds: EntityId[] = [];
    const previousIds = overlayIdsRef.current;
    overlayIdsRef.current = [];
    previousIds.forEach((id) => chart.removeEntity(id));

    const addShape = async (operation: Promise<EntityId>) => {
      const id = await operation;
      if (active) {
        createdIds.push(id);
        overlayIdsRef.current = createdIds;
      } else {
        chart.removeEntity(id);
      }
    };

    const draw = async () => {
      await chart.dataReady();
      if (!active) return;
      const firstTime = data.candles[0]?.time;
      const lastTime = data.candles.at(-1)?.time;
      if (firstTime === undefined || lastTime === undefined) return;

      const operations: Promise<void>[] = [];
      for (const zone of data.overlays.zones) {
        operations.push(addShape(chart.createMultipointShape(
          [{ time: firstTime, price: zone.top }, { time: lastTime, price: zone.bottom }],
          {
            shape: 'rectangle',
            lock: true,
            disableSelection: true,
            disableSave: true,
            disableUndo: true,
            overrides: {
              linecolor: zone.color,
              backgroundColor: zone.color,
              fillBackground: true,
              transparency: 86,
              linewidth: 1,
            },
          },
        )));
      }
      for (const line of data.overlays.lines) {
        const first = line.data[0];
        const last = line.data.at(-1);
        if (!first || !last) continue;
        operations.push(addShape(chart.createMultipointShape(
          [{ time: first.time, price: first.value }, { time: last.time, price: last.value }],
          {
            shape: 'trend_line',
            lock: true,
            disableSelection: true,
            disableSave: true,
            disableUndo: true,
            overrides: {
              linecolor: line.color,
              linewidth: Math.max(1, Math.min(4, line.width)),
              linestyle: line.style.toLowerCase().includes('dash') ? 2 : 0,
            },
          },
        )));
      }
      for (const marker of data.overlays.markers) {
        const candle = data.candles.find((item) => item.time === marker.time);
        if (!candle) continue;
        const price = marker.position === 'aboveBar'
          ? candle.high
          : marker.position === 'belowBar' ? candle.low : candle.close;
        const shape = marker.shape === 'arrowUp' || marker.position === 'belowBar'
          ? 'arrow_up'
          : 'arrow_down';
        operations.push(addShape(chart.createShape(
          { time: marker.time, price },
          {
            shape,
            text: marker.text,
            lock: true,
            disableSelection: true,
            disableSave: true,
            disableUndo: true,
            overrides: { linecolor: marker.color, color: marker.color },
          },
        )));
      }

      if (isValidRiskReward(riskRewardRef.current)) {
        const levels = riskRewardRef.current;
        const rewardTop = Math.max(levels.entry, levels.target);
        const rewardBottom = Math.min(levels.entry, levels.target);
        const riskTop = Math.max(levels.entry, levels.stop);
        const riskBottom = Math.min(levels.entry, levels.stop);
        operations.push(addShape(chart.createMultipointShape(
          [{ time: firstTime, price: rewardTop }, { time: lastTime, price: rewardBottom }],
          {
            shape: 'rectangle',
            lock: true,
            disableSelection: true,
            disableSave: true,
            disableUndo: true,
            overrides: { linecolor: '#10b981', backgroundColor: '#10b981', fillBackground: true, transparency: 88 },
          },
        )));
        operations.push(addShape(chart.createMultipointShape(
          [{ time: firstTime, price: riskTop }, { time: lastTime, price: riskBottom }],
          {
            shape: 'rectangle',
            lock: true,
            disableSelection: true,
            disableSave: true,
            disableUndo: true,
            overrides: { linecolor: '#ef4444', backgroundColor: '#ef4444', fillBackground: true, transparency: 88 },
          },
        )));
        for (const [label, value, color] of [
          ['ENTRY', levels.entry, '#f59e0b'],
          ['STOP', levels.stop, '#ef4444'],
          ['TARGET', levels.target, '#10b981'],
        ] as const) {
          operations.push(addShape(chart.createShape(
            { time: lastTime, price: value },
            {
              shape: 'horizontal_line',
              text: `${label} ${value}`,
              lock: true,
              disableSelection: true,
              disableSave: true,
              disableUndo: true,
              overrides: { linecolor: color, linewidth: 2, linestyle: 2 },
            },
          )));
        }
      }

      await Promise.all(operations);
    };

    void draw().catch((cause: unknown) => {
      if (active) setOverlayError(cause instanceof Error ? cause.message : 'Could not draw the analysis overlays.');
    });

    return () => {
      active = false;
      createdIds.forEach((id) => chart.removeEntity(id));
      if (overlayIdsRef.current === createdIds) overlayIdsRef.current = [];
    };
  }, [data, riskReward?.entry, riskReward?.stop, riskReward?.target, riskReward?.direction, widgetReady]);

  async function explainChart() {
    if (!data?.candles.length) return;
    if (data.provenance.demo === true) {
      setExplanationError('TAE explanations require live chart data; demo candles are not analyzed.');
      return;
    }
    const asOf = Math.floor(crosshairRef.current?.time ?? data.candles.at(-1)!.time);
    setExplaining(true);
    setExplanation(null);
    setExplanationError('');
    try {
      const result = await post<ChartExplanation>('/v1/chart/explain', {
        symbol: data.symbol,
        tf: data.tf,
        to: asOf,
        question: 'Explain the TAE-verified technical context visible on this chart as of the selected candle. Describe the evidence and invalidation conditions without predicting prices or recommending a trade.',
      });
      setExplanation(result);
    } catch (cause) {
      setExplanationError(cause instanceof Error ? cause.message : 'Could not load the TAE explanation.');
    } finally {
      setExplaining(false);
    }
  }

  async function evaluateMl() {
    if (!data) return;
    setEvaluatingMl(true);
    setMlEvaluation(null);
    setMlError('');
    try {
      const result = await post<MLEvaluation>('/v1/ml/evaluate', {
        symbol: data.symbol,
        tf: data.tf,
        bars: 1000,
        horizon: 5,
        train_fraction: 0.7,
        refresh: true,
      });
      setMlEvaluation(result);
    } catch (cause) {
      setMlError(cause instanceof Error ? cause.message : 'Could not evaluate the experimental ML baseline.');
    } finally {
      setEvaluatingMl(false);
    }
  }

  function startRiskRewardDrawing() {
    pendingRiskPricesRef.current = [];
    riskRewardDrawingRef.current = true;
    setRiskRewardDrawing(true);
    setRiskRewardStep(0);
    setRiskRewardError('');
  }

  function cancelRiskRewardDrawing() {
    pendingRiskPricesRef.current = [];
    riskRewardDrawingRef.current = false;
    setRiskRewardDrawing(false);
    setRiskRewardStep(0);
    setRiskRewardError('');
  }

  return (
    <section className={`advanced-chart-panel ${dark ? 'advanced-chart-dark' : ''}`}>
      <div className="advanced-chart-toolbar" role="toolbar" aria-label="Advanced chart controls">
        {riskReward && <button
          type="button"
          className={riskRewardDrawing ? 'active' : ''}
          aria-pressed={riskRewardDrawing}
          onClick={riskRewardDrawing ? cancelRiskRewardDrawing : startRiskRewardDrawing}
        >
          {riskRewardDrawing ? 'Cancel risk/reward' : 'Place risk/reward'}
        </button>}
        <button type="button" disabled={loading || explaining || !data} onClick={() => void explainChart()}>
          {explaining ? 'Analyzing…' : crosshairPrice === null ? 'Explain latest candle' : 'Explain hovered candle'}
        </button>
        <button type="button" disabled={loading || evaluatingMl || !data} onClick={() => void evaluateMl()}>
          {evaluatingMl ? 'Evaluating…' : 'Evaluate ML baseline'}
        </button>
        <span>
          {riskRewardDrawing
            ? `Move crosshair and click to place ${riskRewardStep === 0 ? 'entry' : riskRewardStep === 1 ? 'stop-loss' : 'take-profit'}`
            : riskRewardError || (crosshairPrice === null ? 'Use the drawing toolbar or hover a candle to inspect its price' : `Crosshair ${crosshairPrice.toLocaleString(undefined, { maximumFractionDigits: 6 })}`)}
        </span>
      </div>
      <div className="advanced-chart-frame" style={{ height, minHeight: height }}>
        <div ref={container} className="advanced-chart-canvas" aria-label="TradingView Advanced Charts market chart" />
        {loading && <div className="chart-loading"><span className="spinner" /> Preparing provider-backed chart…</div>}
        {!loading && !data?.candles.length && <div className="chart-empty">Chart data is currently unavailable.</div>}
        {loadingError && <div className="chart-error" role="alert">{loadingError}</div>}
      </div>
      {overlayError && <div className="chart-error" role="alert">Analysis overlays failed: {overlayError}</div>}
      {explanationError && <div className="chart-error" role="alert">{explanationError}</div>}
      {explanation && <section className="advanced-chart-explanation" aria-live="polite">
        <strong>TAE explanation</strong>
        <p>{explanation.text}</p>
        <small>Analysis as of {new Date(explanation.as_of * 1000).toLocaleString()}{explanation.lookahead ? ' · lookahead warning' : ' · no later candles used'}.</small>
      </section>}
      {mlError && <div className="chart-error" role="alert">{mlError}</div>}
      {mlEvaluation && <section className="advanced-chart-explanation" aria-live="polite">
        <strong>Experimental ML · historical holdout, not a forecast</strong>
        <div className="advanced-chart-ml-metrics">
          <span>Directional accuracy <b>{(mlEvaluation.test.directional_accuracy * 100).toFixed(1)}%</b></span>
          <span>Majority baseline <b>{(mlEvaluation.test.majority_baseline_accuracy * 100).toFixed(1)}%</b></span>
          <span>Brier score <b>{mlEvaluation.test.brier_score_direction_only.toFixed(3)}</b></span>
          <span>Test samples <b>{mlEvaluation.split.test_samples}</b></span>
        </div>
        <small>{mlEvaluation.horizon_bars}-bar horizon · {mlEvaluation.split.train_samples} chronological training samples · as of {new Date(mlEvaluation.as_of * 1000).toLocaleString()} · {mlEvaluation.source}</small>
        <small>{mlEvaluation.warning}</small>
      </section>}
    </section>
  );
}
