import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  CandlestickChart,
  ChevronDown,
  CircleHelp,
  Clock3,
  FlaskConical,
  Gauge,
  Menu,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { ChartPayload } from './ChartPanel';
import { MARKET_METADATA } from './marketMetadata';
import { request } from './api';

type SnapshotMarket = {
  symbol: string;
  status: 'available' | 'unavailable';
  source: 'api';
  chart?: Pick<ChartPayload, 'symbol' | 'tf' | 'candles' | 'volume' | 'provenance'>;
  error?: string;
};
type MarketSnapshotResponse = {
  markets: Array<{
    symbol: string;
    status: 'available' | 'unavailable';
    chart?: SnapshotMarket['chart'];
    error?: string;
  }>;
};

const INSTRUMENTS = MARKET_METADATA;
const CATEGORIES = ['All markets', 'Forex', 'Crypto', 'Commodities'];
const LANDING_FEATURES = [
  { title: 'Advanced charts', detail: 'Professional-grade charting tools.', icon: CandlestickChart },
  { title: 'Multi-timeframe analysis', detail: 'Analyze across all timeframes.', icon: BarChart3 },
  { title: 'Strategy lab', detail: 'Backtest and refine your strategies.', icon: FlaskConical },
  { title: 'Trade simulator', detail: 'Test strategies risk-free.', icon: Gauge },
  { title: 'Risk calculator', detail: 'Manage risk with precision.', icon: ShieldCheck },
  { title: 'Watchlists & alerts', detail: 'Never miss an opportunity.', icon: Bell },
  { title: 'Economic calendar', detail: 'Follow upcoming market events.', icon: CalendarDays },
  { title: 'AI trading tutor', detail: 'Learn concepts with market context.', icon: BookOpen },
];

export default function LandingPage({
  onSignIn,
}: {
  onSignIn: (screen: 'login' | 'register') => void;
}) {
  const [snapshot, setSnapshot] = useState<SnapshotMarket[]>([]);
  const [snapshotError, setSnapshotError] = useState('');
  const [snapshotLoading, setSnapshotLoading] = useState(true);
  const quotes = useMemo(() => snapshot.flatMap((item) => {
    const candles = item.chart?.candles.slice(-24) ?? [];
    if (item.source !== 'api' || candles.length < 2) return [];
    const instrument = INSTRUMENTS.find((market) => market.symbol === item.symbol);
    if (!instrument) return [];
    const first = candles[0].close;
    const last = candles[candles.length - 1].close;
    if (first <= 0) return [];
    return {
      symbol: item.symbol,
      source: 'Market API' as const,
      price: last,
      change: ((last - first) / first) * 100,
    };
  }), [snapshot]);
  const [category, setCategory] = useState('All markets');
  const [search, setSearch] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    request<MarketSnapshotResponse>('/v1/public/market-snapshot', {}, false)
      .then((response) => {
        if (!Array.isArray(response.markets)) throw new Error('The market API returned an invalid snapshot.');
        if (!active) return;
        setSnapshot(INSTRUMENTS.slice(0, 5).map((instrument) => {
          const result = response.markets.find((market) => market.symbol === instrument.symbol);
          if (result?.status === 'available' && result.chart?.candles.length) {
            return { symbol: instrument.symbol, status: 'available', source: 'api', chart: result.chart };
          }
          return {
            symbol: instrument.symbol,
            status: 'unavailable',
            source: 'api',
            error: result?.error ?? 'Live market data is unavailable for this instrument.',
          };
        }));
        setSnapshotLoading(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setSnapshotError(cause instanceof Error ? cause.message : 'Market snapshot request failed.');
        setSnapshot([]);
        setSnapshotLoading(false);
      });
    return () => { active = false; };
  }, []);

  const filteredMarkets = useMemo(() => INSTRUMENTS.filter((market) => {
    const categoryMatch = category === 'All markets' || market.category === category;
    const queryMatch = !search || `${market.label} ${market.name}`.toLowerCase().includes(search.toLowerCase());
    return categoryMatch && queryMatch;
  }), [category, search]);
  const heroChart = snapshot.find((item) => item.symbol === 'BTCUSD')?.chart;

  return (
    <main className="landing-page">
      <section className="landing-hero">
        <header className="landing-nav">
          <a className="brand brand-light landing-brand" href="#top" aria-label="ZenTrade home">
            <span className="brand-mark"><i /><i /><i /><i /></span><span>ZenTrade</span>
          </a>
          <button className="landing-menu-toggle" type="button" aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'} onClick={() => setMobileMenuOpen((open) => !open)}>
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <nav className={`landing-links ${mobileMenuOpen ? 'open' : ''}`} aria-label="Landing navigation">
            <a href="#features" onClick={() => setMobileMenuOpen(false)}>Products <ChevronDown size={12} /></a>
            <a href="#markets" onClick={() => setMobileMenuOpen(false)}>Markets <ChevronDown size={12} /></a>
            <a href="#intelligence" onClick={() => setMobileMenuOpen(false)}>AI Analyst</a>
            <a href="#features" onClick={() => setMobileMenuOpen(false)}>Resources <ChevronDown size={12} /></a>
          </nav>
          <div className="landing-nav-actions">
            <a className="landing-search-link" href="#markets" aria-label="Search markets"><Search size={17} /></a>
            <button type="button" className="landing-signin" onClick={() => onSignIn('login')}>Sign in</button>
            <button type="button" className="landing-get-started" onClick={() => onSignIn('register')}>Get started <ArrowRight size={14} /></button>
          </div>
        </header>

        <div className="landing-hero-content" id="top">
          <div className="landing-copy">
            <span className="landing-eyebrow"><i /> MARKET DATA WORKSPACE</span>
            <h1>See the Market.<br /><span>Understand the Move.</span></h1>
            <p>Explore provider-backed market data and professional chart layouts. Availability depends on connected services.</p>
            <div className="landing-hero-actions">
              <button type="button" className="landing-primary" onClick={() => onSignIn('register')}>Get started <ArrowRight size={15} /></button>
              <a className="landing-secondary" href="#markets">Explore markets</a>
            </div>
            <div className="landing-trust"><span className="trust-avatars" aria-hidden="true"><i>J</i><i>A</i><i>M</i><i>K</i></span><span>Data-led tools for more disciplined decisions</span></div>
          </div>
          <div className="landing-terminal">
            <div className="terminal-topbar">
              <span className="terminal-brand"><span className="brand-mark"><i /><i /><i /><i /></span> ZenTrade</span>
              <a href="#markets"><Search size={13} /> Search markets...</a>
              <span className="terminal-avatar">Z</span>
            </div>
            <div className="terminal-instrument">
              <span className="terminal-coin">₿</span><strong>BTC/USD</strong><span>·</span><small>1h</small>
              {heroChart?.candles.length ? <b className="terminal-price">{formatPrice(heroChart.candles.at(-1)?.close)} <em>{formatChange(heroChart.candles)}</em></b> : <b className="terminal-price">{snapshotLoading ? 'Loading market data…' : 'Market data unavailable'}</b>}
            </div>
            <div className="terminal-chart">
              {heroChart?.candles.length
                ? <MarketCandles chart={heroChart} />
                : <div className="landing-chart-empty">{snapshotLoading ? 'Loading provider chart data…' : 'Provider chart data is unavailable.'}</div>}
            </div>
            <div className="terminal-footer"><span><i className="live-dot" /> {heroChart ? 'MARKET API' : 'DATA UNAVAILABLE'}</span><span>{heroChart ? 'READ-ONLY MARKET DATA' : 'NO SAMPLE DATA'}</span><span>No trading connected</span></div>
          </div>
        </div>
      </section>

      <section className="landing-ticker" aria-label="Market prices">
        <div className="ticker-live"><i className="live-dot" /> {snapshotLoading ? 'LOADING MARKET API' : snapshot.some((item) => item.status === 'available') ? 'MARKET API' : 'DATA UNAVAILABLE'}</div>
        {INSTRUMENTS.slice(0, 6).map((instrument) => {
          const market = snapshot.find((item) => item.symbol === instrument.symbol);
          const candles = market?.chart?.candles ?? [];
          const quote = quotes.find((item) => item.symbol === instrument.symbol);
          return <div className="ticker-item" key={instrument.symbol}>
            <span className={`ticker-icon ${instrument.category.toLowerCase()}`}>{instrument.icon}</span>
            <span className="ticker-data"><b>{instrument.label}</b><small>{quote ? formatPrice(quote.price) : '—'}</small></span>
            {quote && <span className={`ticker-change ${quote.change >= 0 ? 'positive' : 'negative'}`}>{quote.change >= 0 ? '+' : ''}{quote.change.toFixed(2)}%</span>}
            <MiniTrend candles={candles} />
          </div>;
        })}
      </section>

      <div className="landing-main">
        <section className="landing-market-section" id="markets">
          <div className="landing-section-heading">
            <div><span className="landing-section-mark" /><h2>Market overview</h2><p>{snapshotError ? `Market snapshot unavailable: ${snapshotError}` : 'Read-only provider market snapshots. Unavailable instruments are not filled with sample values.'}</p></div>
            <a href="#market-list">View all markets <ArrowUpRight size={14} /></a>
          </div>
          <div className="landing-overview-grid">
            <div className="landing-market-board">
              <div className="market-category-tabs" role="tablist" aria-label="Market categories">
                {CATEGORIES.map((item) => <button key={item} type="button" role="tab" aria-selected={category === item} className={category === item ? 'selected' : ''} onClick={() => setCategory(item)}>{item}</button>)}
              </div>
              <label className="market-search"><Search size={14} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search instruments" aria-label="Search instruments" /></label>
              <div className="market-table" id="market-list">
                {filteredMarkets.map((instrument) => {
                  const market = snapshot.find((item) => item.symbol === instrument.symbol);
                  const candles = market?.chart?.candles ?? [];
                  const quote = quotes.find((item) => item.symbol === instrument.symbol);
                  return <button className="market-row" type="button" key={instrument.symbol} onClick={() => onSignIn('login')}>
                    <span className={`market-row-icon ${instrument.category.toLowerCase()}`}>{instrument.icon}</span>
                    <span className="market-row-name"><b>{instrument.label}</b><small>{instrument.name}</small></span>
                    <span className="market-row-price">{quote ? formatPrice(quote.price) : '—'}</span>
                    <span className={`market-row-change ${quote ? quote.change >= 0 ? 'positive' : 'negative' : ''}`}>{quote ? `${quote.change >= 0 ? '+' : ''}${quote.change.toFixed(2)}% · Market API` : snapshotLoading ? 'Loading' : 'Unavailable'}</span>
                    <MiniTrend candles={candles} />
                  </button>;
                })}
                {!filteredMarkets.length && <div className="market-no-results">No instruments match this search.</div>}
              </div>
            </div>
            <div className="landing-intelligence" id="intelligence">
              <div className="landing-section-heading compact-heading"><div><span className="landing-section-mark" /><h2>AI intelligence</h2><p>Evidence-first analysis. Clearer decisions.</p></div><Sparkles size={18} /></div>
              <div className="intelligence-preview">
                <div className="intelligence-chart-head"><span>{heroChart?.symbol ?? 'BTCUSD'} · {heroChart?.tf ?? '1h'}</span><span className="data-source-pill">{heroChart ? 'Market API' : 'Unavailable'}</span></div>
                {heroChart?.candles.length
                  ? <MarketCandles chart={heroChart} compact />
                  : <div className="intelligence-placeholder"><Sparkles size={22} /><span>{snapshotLoading ? 'Loading provider chart data…' : 'Provider chart data is unavailable.'}</span></div>}
                <div className="intelligence-foot"><ShieldCheck size={14} /><span>Read-only market context; not a prediction or trade instruction.</span></div>
              </div>
              <button type="button" className="landing-analysis-link" onClick={() => onSignIn('register')}>Explore AI analysis <ArrowRight size={14} /></button>
            </div>
          </div>
        </section>

        <section className="landing-features" id="features">
          <div className="landing-feature-title"><span className="landing-section-mark" /><h2>Tools for your<br />trading workflow.</h2><p>Use connected market data and available analysis tools in one workspace.</p><button type="button" className="landing-outline-small" onClick={() => onSignIn('register')}>Explore features <ArrowRight size={13} /></button></div>
          {LANDING_FEATURES.map(({ title, detail, icon: Icon }) => <button className="landing-feature" type="button" key={title} onClick={() => onSignIn('register')}><Icon size={20} /><b>{title}</b><span>{detail}</span></button>)}
        </section>

        <section className="landing-bottom-grid">
          <div className="landing-workspace-card">
            <div className="workspace-mini"><div className="workspace-mini-top"><i /><i /><i /><span>ZenTrade Workspace</span></div><div className="workspace-mini-chart"><MarketCandles chart={heroChart} compact /></div></div>
            <div><span className="landing-section-mark" /><h2>From discovery to planning</h2><p>Explore provider market data, grounded analysis, and risk simulation tools.</p><button type="button" className="landing-light-button" onClick={() => onSignIn('register')}>Try ZenTrade <ArrowRight size={13} /></button></div>
          </div>
          <div className="landing-info-card">
            <div className="landing-section-heading compact-heading"><div><span className="landing-section-mark" /><h2>Built around your process</h2><p>Learn, compare, and plan before placing a trade.</p></div><CircleHelp size={17} /></div>
            <ul><li><Sparkles size={14} /> AI explanations grounded in chart facts</li><li><FlaskConical size={14} /> Deterministic strategy comparisons</li><li><Gauge size={14} /> Risk simulations for hypothetical trades</li><li><Clock3 size={14} /> Source timestamps and market provenance</li></ul>
          </div>
        </section>

        <section className="landing-cta">
          <div><span className="cta-trend"><ArrowUpRight size={23} /></span><div><h2>Start your trading journey with ZenTrade today.</h2><p>Join a more thoughtful trading workflow with clear data and better-informed decisions.</p></div></div>
          <button type="button" onClick={() => onSignIn('register')}>Get started free <ArrowRight size={15} /></button>
        </section>
      </div>

      <footer className="landing-footer">
        <a className="brand brand-dark" href="#top"><span className="brand-mark"><i /><i /><i /><i /></span><span>ZenTrade</span></a>
        <nav><a href="#features">Products</a><a href="#markets">Markets</a><a href="#features">Resources</a><a href="#intelligence">AI analysis</a></nav>
        <span>Public market snapshots are read-only. No live trading is connected.</span>
      </footer>
    </main>
  );
}

function MarketCandles({ chart, compact = false }: { chart?: SnapshotMarket['chart']; compact?: boolean }) {
  const candles = chart?.candles ?? [];
  if (!candles.length) return <div className="landing-chart-empty">Market data is not available.</div>;
  const width = 720;
  const height = compact ? 170 : 255;
  const top = 14;
  const bottom = compact ? 135 : 204;
  const prices = candles.flatMap((candle) => [candle.high, candle.low]);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || max * 0.01 || 1;
  const step = width / candles.length;
  const bodyWidth = Math.max(2, Math.min(7, step * 0.62));
  const y = (price: number) => top + ((max - price) / range) * (bottom - top);
  const volumes = chart?.volume ?? [];
  const maxVolume = Math.max(1, ...volumes.map((point) => point.value));

  return <svg className={`landing-candlestick-chart ${compact ? 'compact' : ''}`} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${chart?.symbol ?? 'Market'} hourly candlestick chart`} preserveAspectRatio="none">
    {[0, 1, 2, 3].map((line) => <g key={line}><line x1="0" x2={width} y1={top + line * ((bottom - top) / 3)} y2={top + line * ((bottom - top) / 3)} className="chart-grid-line" /><text x={width - 5} y={top + line * ((bottom - top) / 3) - 4} textAnchor="end" className="chart-axis-label">{formatPrice(max - line * (range / 3))}</text></g>)}
    {volumes.map((volume, index) => {
      const candle = candles.find((item) => item.time === volume.time);
      if (!candle) return null;
      const barHeight = (volume.value / maxVolume) * (compact ? 17 : 26);
      return <rect key={`vol-${volume.time}`} x={index * step + step * 0.15} y={height - barHeight - 8} width={Math.max(1, step * 0.7)} height={barHeight} fill={volume.color || (candle.close >= candle.open ? '#12bd88' : '#f25f66')} opacity=".48" />;
    })}
    {candles.map((candle, index) => {
      const color = candle.close >= candle.open ? '#11d59a' : '#f0525d';
      const x = index * step + step / 2;
      const bodyTop = Math.min(y(candle.open), y(candle.close));
      const bodyHeight = Math.max(1.5, Math.abs(y(candle.open) - y(candle.close)));
      return <g key={candle.time}><line x1={x} x2={x} y1={y(candle.high)} y2={y(candle.low)} stroke={color} strokeWidth="1.2" /><rect x={x - bodyWidth / 2} y={bodyTop} width={bodyWidth} height={bodyHeight} rx=".7" fill={color} /></g>;
    })}
  </svg>;
}

function MiniTrend({ candles }: { candles: NonNullable<SnapshotMarket['chart']>['candles'] | [] }) {
  if (candles.length < 2) return <span className="mini-trend-empty" aria-hidden="true">—</span>;
  const values = candles.slice(-22).map((candle) => candle.close);
  const min = Math.min(...values);
  const range = Math.max(...values) - min || 1;
  const points = values.map((value, index) => `${(index / (values.length - 1)) * 100},${30 - ((value - min) / range) * 26}`).join(' ');
  return <svg className={`mini-trend ${values.at(-1)! >= values[0] ? 'positive' : 'negative'}`} viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true"><polyline points={points} /></svg>;
}

function formatPrice(value?: number): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const maximumFractionDigits = value >= 1000 ? 2 : value >= 1 ? 4 : 6;
  return new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits }).format(value);
}

function formatChange(candles: NonNullable<SnapshotMarket['chart']>['candles']): string {
  const recent = candles.slice(-25);
  if (recent.length < 2 || recent[0].close === 0) return '—';
  const change = ((recent.at(-1)!.close - recent[0].close) / recent[0].close) * 100;
  return `${change > 0 ? '+' : ''}${change.toFixed(2)}%`;
}

function changeIsPositive(candles: NonNullable<SnapshotMarket['chart']>['candles']): boolean {
  const recent = candles.slice(-25);
  return recent.length > 1 && recent.at(-1)!.close >= recent[0].close;
}
