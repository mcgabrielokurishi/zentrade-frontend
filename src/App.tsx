import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  CalendarDays,
  CandlestickChart,
  CheckCircle2,
  Check,
  ChevronRight,
  ChevronDown,
  Clock3,
  Code2,
  Coins,
  Crosshair,
  Download,
  FileText,
  FlaskConical,
  Filter,
  Gauge,
  House,
  LogOut,
  MessageCircle,
  Newspaper,
  PieChart,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import AuthScreen from './AuthScreen';
import ApiLab from './ApiLab';
import ChartPanel, { type ChartPayload, type EconomicEvent } from './ChartPanel';
import AdvancedChartPanel from './AdvancedChartPanel';
import { ApiError, clearSession, post, postEventStream, refreshSession, request, setAccessToken } from './api';
import { MARKET_METADATA, MARKET_TICKER_SYMBOLS, type MarketMetadata } from './marketMetadata';
import LandingPage from './LandingPage';

type Tab = 'overview' | 'markets' | 'analysis' | 'strategies' | 'simulator' | 'tutor' | 'watchlist' | 'calendar' | 'notifications' | 'api-lab';
type AppPage = 'overview' | 'markets' | 'chart' | 'ai-analysis' | 'screener' | 'strategy-lab' | 'portfolio' | 'watchlist' | 'alerts' | 'news' | 'settings' | 'economic-calendar' | 'risk-simulator' | 'ai-tutor' | 'api-lab';
type Market = MarketMetadata;
type WatchlistItem = { id: string; symbol: string; timeframe: string };
type Watchlist = { id: string; name: string; items: WatchlistItem[] };
type CalendarEvent = EconomicEvent;
type CalendarSubscription = { currencies: string[]; minimumImpact: string; enabled: boolean };
type NotificationItem = { id: string; title: string; body: string; createdAt: string; readAt: string | null };
type ChatMessage = { role: 'user' | 'assistant'; text: string; metadata?: string };
type DemoAlert = { id: string; asset: string; symbol: string; kind: 'Price alert' | 'Indicator alert' | 'Market alert'; condition: string; active: boolean; created: string; triggered?: boolean };
type Quote = MarketMetadata & {
  source: 'Market API';
  price: number;
  change: number;
  sparkline: number[];
  high24h: number;
  low24h: number;
  volume24h: number;
};
type PublicMarketSnapshot = {
  markets: Array<{
    symbol: string;
    status: 'available' | 'unavailable';
    chart?: Pick<ChartPayload, 'candles' | 'volume'>;
    error?: string;
  }>;
};
type ExplainResult = {
  text?: string;
  cached?: boolean;
  degraded?: boolean;
  as_of?: number;
  lookahead?: boolean;
  ai?: { answer?: string | null; status?: string; provider?: string | null };
  disclaimer?: string;
  facts?: Record<string, unknown> & {
    economic_events?: Array<{
      name: string;
      event_at: number;
      impact?: string;
      currency?: string | null;
      country?: string | null;
      actual?: string | null;
      forecast?: string | null;
      previous?: string | null;
    }>;
  };
};
type TutorAnswerResponse = {
  text: string;
  cached: boolean;
  degraded: boolean;
  disclaimer: string;
};
type TutorApiStatus = 'checking' | 'available' | 'unavailable';
type StrategyRule = { name: string; text: string; kind: 'context' | 'trigger'; required: boolean };
type StrategyTemplate = {
  id: string;
  name: string;
  family: string;
  philosophy: string;
  horizon: string;
  description: string;
  long_rules: StrategyRule[];
  short_rules: StrategyRule[];
  exit: string;
  good_regimes: string[];
  avoid_regimes: string[];
  timeframes: string;
  directional: boolean;
  requires_pair: boolean;
};
type StrategyResult = {
  n?: number;
  tf?: string;
  symbol?: string;
  last_close?: number;
  regime?: { tags?: string[]; adx?: number };
  arbitration?: {
    verdict?: { call?: string; net?: number; conviction?: number; disagreement?: number; reason?: string };
    conflicts?: Array<{ type?: string; favoured?: string | null; explanation?: string; resolution?: string }>;
  };
  stances?: Array<{
    strategy_id: string;
    name: string;
    family: string;
    group: string;
    horizon: string;
    direction: string;
    bias: number;
    setup_on: boolean;
    triggered: boolean;
    regime_fit: number;
    edge_weight: number;
    weight: number;
    rules_met: string[];
    rules_unmet: string[];
    plan?: { entry_ref?: number; stop?: number; target?: number | null; exit_rule?: string } | null;
  }>;
  performance?: Record<string, {
    n?: number;
    win_rate?: number;
    avg_r?: number;
    max_dd_r?: number;
    low_sample?: boolean;
    edge_significant?: boolean;
  }>;
  excluded?: Array<{ id: string; reason: string }>;
  warnings?: string[];
};
type SimulationResult = {
  schema_version: string;
  simulated_at: number;
  simulator: {
    calc: Record<string, unknown> & {
      valid?: boolean;
      units?: number;
      position_unit?: string;
      loss_at_stop?: number;
      gain_at_target?: number | null;
      risk_pct?: number;
      rr_net?: number | null;
      issues?: Array<{ level: string; message: string }>;
    };
    context: Record<string, unknown>;
    analysis: string[];
    plain_english: string[];
    warnings: Array<{ level?: string; message?: string }>;
    disclaimer: string;
  };
  market_analysis: Record<string, unknown>;
  market_data: {
    source: string;
    as_of: number;
    candle_count: number;
    snapshot_sha256: string;
    freshness: Record<string, unknown>;
  };
  assumptions: string[];
};
type SimulationStage = { id: string; label: string; status: 'pending' | 'running' | 'complete' };

const MARKETS: Market[] = MARKET_METADATA;
const TIMEFRAMES = ['1m', '5m', '15m', '30m', '1h', '4h', '1d', '1w'];
const NAV: Array<{ id: AppPage; label: string; icon: typeof House }> = [
  { id: 'overview', label: 'Overview', icon: House },
  { id: 'markets', label: 'Markets', icon: BarChart3 },
  { id: 'chart', label: 'Chart', icon: CandlestickChart },
  { id: 'ai-analysis', label: 'AI Analysis', icon: Sparkles },
  { id: 'screener', label: 'Screener', icon: Filter },
  { id: 'strategy-lab', label: 'Strategy Lab', icon: FlaskConical },
  { id: 'portfolio', label: 'Portfolio', icon: PieChart },
  { id: 'watchlist', label: 'Watchlist', icon: Star },
  { id: 'alerts', label: 'Alerts', icon: Bell },
  { id: 'news', label: 'News', icon: Newspaper },
  { id: 'api-lab', label: 'AI API Lab', icon: Code2 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function pageFromPath(pathname: string): AppPage {
  const path = pathname.replace(/\/+$/, '') || '/';
  const page = NAV.find((item) => `/${item.id}` === path)?.id;
  if (page) return page;
  if (path === '/alert') return 'alerts';
  if (path === '/calendar') return 'economic-calendar';
  if (path === '/simulator') return 'risk-simulator';
  if (path === '/tutor') return 'ai-tutor';
  if (path === '/analysis') return 'ai-analysis';
  return 'overview';
}

function tabForPage(page: AppPage): Tab {
  if (page === 'markets' || page === 'chart' || page === 'screener') return 'markets';
  if (page === 'ai-analysis') return 'analysis';
  if (page === 'strategy-lab') return 'strategies';
  if (page === 'portfolio' || page === 'watchlist') return 'watchlist';
  if (page === 'alerts' || page === 'settings') return 'notifications';
  if (page === 'news' || page === 'economic-calendar') return 'calendar';
  if (page === 'risk-simulator') return 'simulator';
  if (page === 'ai-tutor') return 'tutor';
  if (page === 'api-lab') return 'api-lab';
  return 'overview';
}

export default function App() {
  const [sessionReady, setSessionReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [tutorApiStatus, setTutorApiStatus] = useState<TutorApiStatus>('checking');
  const [authScreen, setAuthScreen] = useState<'login' | 'register' | null>(null);
  const [startupError, setStartupError] = useState('');
  const [activePage, setActivePage] = useState<AppPage>(() => pageFromPath(window.location.pathname));
  const [activeTab, setActiveTabState] = useState<Tab>(() => tabForPage(pageFromPath(window.location.pathname)));
  const [analysisSection, setAnalysisSection] = useState('AI Analysis');
  const [assistantQuestion, setAssistantQuestion] = useState('');
  const [assistantMessages, setAssistantMessages] = useState<ChatMessage[]>([
    { role: 'assistant', text: 'Hi, I’m ZenTrade AI. Ask a trading question, or ask me to explain the chart you are viewing.' },
  ]);
  const [marketCategory, setMarketCategory] = useState('All Markets');
  const [terminalWatchlistTab, setTerminalWatchlistTab] = useState('Watchlist');
  const [watchlistMoverTab, setWatchlistMoverTab] = useState('Gainers');
  const [symbol, setSymbol] = useState(() => pageFromPath(window.location.pathname) === 'chart' ? 'XAUUSD' : 'BTCUSD');
  const [timeframe, setTimeframe] = useState('1h');
  const [chart, setChart] = useState<ChartPayload | null>(null);
  const [chartSource, setChartSource] = useState<'api' | 'unavailable'>('unavailable');
  const [chartLoading, setChartLoading] = useState(false);
  const [chartReload, setChartReload] = useState(0);
  const [chartError, setChartError] = useState('');
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [quoteReload, setQuoteReload] = useState(0);
  const [quoteError, setQuoteError] = useState('');
  const [watchlists, setWatchlists] = useState<Watchlist[]>([]);
  const [watchlistError, setWatchlistError] = useState('');
  const [watchlistReload, setWatchlistReload] = useState(0);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [calendarError, setCalendarError] = useState('');
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarSyncing, setCalendarSyncing] = useState(false);
  const [calendarReload, setCalendarReload] = useState(0);
  const [calendarFrom, setCalendarFrom] = useState(() => utcDateString(new Date()));
  const [calendarTo, setCalendarTo] = useState(() => utcDateString(new Date(Date.now() + 7 * 86_400_000)));
  const [calendarCurrency, setCalendarCurrency] = useState('');
  const [calendarImpact, setCalendarImpact] = useState('');
  const [calendarSubscription, setCalendarSubscription] = useState<CalendarSubscription>({ currencies: [], minimumImpact: 'high', enabled: false });
  const [calendarSubscriptionError, setCalendarSubscriptionError] = useState('');
  const [calendarSubscriptionSaving, setCalendarSubscriptionSaving] = useState(false);
  const [notificationItems, setNotificationItems] = useState<NotificationItem[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationsError, setNotificationsError] = useState('');
  const [notificationReload, setNotificationReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [explanation, setExplanation] = useState<ExplainResult | null>(null);
  const [strategy, setStrategy] = useState<StrategyResult | null>(null);
  const [strategyLoading, setStrategyLoading] = useState(false);
  const [strategyAiLoading, setStrategyAiLoading] = useState(false);
  const [strategyAiAnswer, setStrategyAiAnswer] = useState('');
  const [strategyAiError, setStrategyAiError] = useState('');
  const [strategyView, setStrategyView] = useState('All Strategies');
  const [strategyPeriod, setStrategyPeriod] = useState('6M');
  const [strategyTemplates, setStrategyTemplates] = useState<StrategyTemplate[]>([]);
  const [strategyTemplateError, setStrategyTemplateError] = useState('');
  const [selectedStrategyTemplate, setSelectedStrategyTemplate] = useState('');
  const [strategyBuilderOpen, setStrategyBuilderOpen] = useState(false);
  const [strategyDraft, setStrategyDraft] = useState('');
  const [tutorQuestion, setTutorQuestion] = useState('');
  const [tutorAnswer, setTutorAnswer] = useState('');
  const [simulation, setSimulation] = useState<SimulationResult | null>(null);
  const [simulationStages, setSimulationStages] = useState<SimulationStage[]>([]);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [riskBalance, setRiskBalance] = useState('10000');
  const [riskPercent, setRiskPercent] = useState('1');
  const [winRate, setWinRate] = useState('40');
  const [simulationEntry, setSimulationEntry] = useState('');
  const [simulationStop, setSimulationStop] = useState('');
  const [simulationTarget, setSimulationTarget] = useState('');
  const [simulationSymbol, setSimulationSymbol] = useState('BTCUSD');
  const [simulationChart, setSimulationChart] = useState<ChartPayload | null>(null);
  const [simulationChartLoading, setSimulationChartLoading] = useState(false);
  const [simulationChartRefreshing, setSimulationChartRefreshing] = useState(false);
  const [simulationChartError, setSimulationChartError] = useState('');
  const [simulationChartReload, setSimulationChartReload] = useState(0);
  const simulationChartKey = useRef('');
  const [direction, setDirection] = useState<'long' | 'short'>('long');
  const [globalSearch, setGlobalSearch] = useState('');

  const navigateToPage = useCallback((page: AppPage) => {
    setActivePage(page);
    setActiveTabState(tabForPage(page));
    const path = `/${page}`;
    if (window.location.pathname !== path) window.history.pushState(null, '', path);
  }, []);

  const setActiveTab = useCallback((tab: Tab) => {
    const pageForTab: Record<Tab, AppPage> = {
      overview: 'overview',
      markets: 'markets',
      analysis: 'ai-analysis',
      strategies: 'strategy-lab',
      simulator: 'risk-simulator',
      tutor: 'ai-tutor',
      watchlist: 'watchlist',
      calendar: 'economic-calendar',
      notifications: 'alerts',
      'api-lab': 'api-lab',
    };
    navigateToPage(pageForTab[tab]);
  }, [navigateToPage]);

  useEffect(() => {
    const syncPage = () => {
      const page = pageFromPath(window.location.pathname);
      setActivePage(page);
      setActiveTabState(tabForPage(page));
    };
    window.addEventListener('popstate', syncPage);
    return () => window.removeEventListener('popstate', syncPage);
  }, []);

  useEffect(() => {
    let active = true;
    const expireSession = () => {
      clearSession();
      setSignedIn(false);
    };
    window.addEventListener('zentrade:session-expired', expireSession);
    refreshSession()
      .then(() => { if (active) setSignedIn(true); })
      .catch((cause: unknown) => {
        if (!active) return;
        if (!(cause instanceof ApiError && cause.status === 401)) {
          setStartupError(errorText(cause));
        }
      })
      .finally(() => { if (active) setSessionReady(true); });
    return () => {
      active = false;
      window.removeEventListener('zentrade:session-expired', expireSession);
    };
  }, []);

  useEffect(() => {
    if (!signedIn) {
      setTutorApiStatus('checking');
      return;
    }
    let active = true;
    request<{ status: string }>('/v1/tutor/healthz')
      .then((health) => {
        if (active) setTutorApiStatus(health.status === 'ok' ? 'available' : 'unavailable');
      })
      .catch(() => {
        if (active) setTutorApiStatus('unavailable');
      });
    return () => { active = false; };
  }, [signedIn]);

  useEffect(() => {
    if (!signedIn) {
      setStrategyTemplates([]);
      setStrategyTemplateError('');
      setSelectedStrategyTemplate('');
      return;
    }
    let active = true;
    request<{ strategies: StrategyTemplate[] }>('/v1/strategies/registry')
      .then((response) => {
        if (!Array.isArray(response.strategies)
          || !response.strategies.every(isStrategyTemplate)) {
          throw new Error('The strategy registry returned an invalid response.');
        }
        if (!active) return;
        setStrategyTemplates(response.strategies);
        setSelectedStrategyTemplate((selected) => response.strategies.some((item) => item.id === selected) ? selected : '');
        setStrategyTemplateError('');
      })
      .catch((cause: unknown) => {
        if (active) setStrategyTemplateError(`Could not load strategy templates: ${apiFailureText(cause)}`);
      });
    return () => { active = false; };
  }, [signedIn]);

  useEffect(() => {
    if (!signedIn) {
      setWatchlists([]);
      setWatchlistError('');
      return;
    }
    let active = true;
    request<Watchlist[]>('/v1/watchlists')
      .then((response) => {
        if (!Array.isArray(response)) throw new Error('The watchlist API returned an invalid response.');
        if (active) {
          setWatchlists(response.map((list) => ({
            ...list,
            items: Array.isArray(list.items) ? list.items : [],
          })));
          setWatchlistError('');
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setWatchlists([]);
          setWatchlistError(`Watchlists unavailable: ${apiFailureText(cause)}`);
        }
      });
    return () => { active = false; };
  }, [signedIn, watchlistReload]);

  useEffect(() => {
    if (!signedIn) {
      setNotificationItems([]);
      setUnreadNotifications(0);
      setNotificationsError('');
      return;
    }
    let active = true;
    request<{ items: NotificationItem[]; unreadCount: number }>('/v1/notifications')
      .then((result) => {
        if (!Array.isArray(result.items) || typeof result.unreadCount !== 'number') {
          throw new Error('The notifications API returned an invalid response.');
        }
        if (active) {
          setNotificationItems(result.items);
          setUnreadNotifications(result.unreadCount);
          setNotificationsError('');
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setNotificationItems([]);
          setUnreadNotifications(0);
          setNotificationsError(`Notifications unavailable: ${apiFailureText(cause)}`);
        }
      });
    return () => { active = false; };
  }, [signedIn, notificationReload]);

  useEffect(() => {
    if (!signedIn) {
      setCalendarSubscription({ currencies: [], minimumImpact: 'high', enabled: false });
      setCalendarSubscriptionError('');
      return;
    }
    let active = true;
    request<CalendarSubscription | null>('/v1/calendar/subscription')
      .then((subscription) => {
        if (active && subscription) setCalendarSubscription(subscription);
      })
      .catch((cause: unknown) => {
        if (active) setCalendarSubscriptionError(`Calendar preference unavailable: ${apiFailureText(cause)}`);
      });
    return () => { active = false; };
  }, [signedIn]);

  const acceptSession = useCallback((token: string, codes?: string[]) => {
    setAccessToken(token);
    setSignedIn(true);
    setAuthScreen(null);
    setStartupError('');
    if (codes?.length) setRecoveryCodes(codes);
  }, []);

  useEffect(() => {
    if (!signedIn) {
      setChart(null);
      setChartSource('unavailable');
      setChartLoading(false);
      setChartError('');
      return;
    }
    if (activePage === 'risk-simulator') {
      setChartLoading(false);
      return;
    }
    let active = true;
    setChartLoading(true);
    setChartError('');
    setExplanation(null);
    setStrategy(null);
    setStrategyAiAnswer('');
    setStrategyAiError('');
    setChart(null);
    setChartSource('unavailable');
    const query = new URLSearchParams({ symbol, tf: timeframe, bars: '800' });
    request<ChartPayload>(`/v1/chart?${query.toString()}`)
      .then((result) => {
        if (!result.candles?.length) throw new Error('The market API returned no chart candles.');
        if (!active) return;
        setChart(result);
        setChartSource('api');
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setChart(null);
        setChartSource('unavailable');
        setChartError(`Market data unavailable (${apiFailureText(cause)}). No sample candles are substituted.`);
      })
      .finally(() => {
        if (active) setChartLoading(false);
      });
    return () => {
      active = false;
    };
  }, [signedIn, activePage, symbol, timeframe, chartReload]);

  useEffect(() => {
    if (!signedIn) {
      simulationChartKey.current = '';
      setSimulationChart(null);
      setSimulationChartLoading(false);
      setSimulationChartRefreshing(false);
      setSimulationChartError('');
      return;
    }
    if (activePage !== 'risk-simulator') {
      setSimulationChartLoading(false);
      setSimulationChartRefreshing(false);
      return;
    }

    const key = `${simulationSymbol}:${timeframe}`;
    const instrumentChanged = simulationChartKey.current !== key;
    simulationChartKey.current = key;
    if (instrumentChanged) {
      setSimulationChart(null);
      setSimulationChartError('');
    }

    let active = true;
    let inFlight = false;
    let firstRequest = instrumentChanged;
    const refreshChart = async () => {
      if (inFlight) return;
      inFlight = true;
      if (firstRequest) setSimulationChartLoading(true);
      else setSimulationChartRefreshing(true);

      const query = new URLSearchParams({ symbol: simulationSymbol, tf: timeframe, bars: '1000' });
      try {
        const result = await request<ChartPayload>(`/v1/chart?${query.toString()}`);
        if (!result.candles?.length) throw new Error('The market API returned no chart candles.');
        if (active) {
          setSimulationChart(result);
          setSimulationChartError('');
        }
      } catch (cause) {
        if (active) setSimulationChartError(`Live chart update failed: ${apiFailureText(cause)}`);
      } finally {
        inFlight = false;
        firstRequest = false;
        if (active) {
          setSimulationChartLoading(false);
          setSimulationChartRefreshing(false);
        }
      }
    };

    void refreshChart();
    const intervalId = window.setInterval(() => void refreshChart(), 60_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [signedIn, activePage, simulationSymbol, timeframe, simulationChartReload]);

  useEffect(() => {
    if (!signedIn) {
      setCalendarEvents([]);
      setCalendarError('');
      setCalendarLoading(false);
      return;
    }
    let active = true;
    setCalendarLoading(true);
    setCalendarError('');
    const query = new URLSearchParams({ from: calendarFrom, to: calendarTo });
    if (calendarCurrency) query.set('currency', calendarCurrency);
    if (calendarImpact) query.set('impact', calendarImpact);
    request<CalendarEvent[]>(`/v1/calendar/events?${query.toString()}`)
      .then((events) => {
        if (!Array.isArray(events)) throw new Error('The calendar API returned an invalid response.');
        if (active) setCalendarEvents(events);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setCalendarEvents([]);
        setCalendarError(`Calendar data unavailable: ${apiFailureText(cause)}`);
      })
      .finally(() => { if (active) setCalendarLoading(false); });
    return () => { active = false; };
  }, [signedIn, calendarFrom, calendarTo, calendarCurrency, calendarImpact, calendarReload]);

  useEffect(() => {
    if (!signedIn) {
      setQuotes([]);
      setQuoteError('');
      return;
    }
    let active = true;
    request<PublicMarketSnapshot>('/v1/public/market-snapshot', {}, false)
      .then((snapshot) => {
        if (!Array.isArray(snapshot.markets)) throw new Error('The market API returned an invalid snapshot.');
        if (!active) return;
        const liveQuotes = MARKET_METADATA.flatMap((marketInfo) => {
          const market = snapshot.markets.find((item) => item.symbol === marketInfo.symbol);
          const candles = market?.status === 'available' ? market.chart?.candles.slice(-24) ?? [] : [];
          if (!candles.length) return [];
          const first = candles[0].close;
          const last = candles[candles.length - 1].close;
          if (first <= 0) return [];
          const volumeByTime = new Map((market?.chart?.volume ?? []).map((item) => [item.time, item.value]));
          return [{
            ...marketInfo,
            source: 'Market API' as const,
            price: last,
            change: ((last - first) / first) * 100,
            high24h: Math.max(...candles.map((candle) => candle.high)),
            low24h: Math.min(...candles.map((candle) => candle.low)),
            volume24h: candles.reduce((total, candle) => total + (volumeByTime.get(candle.time) ?? 0), 0),
            sparkline: candles.map((candle) => candle.close),
          }];
        });
        setQuotes(liveQuotes);
        setQuoteError('');
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setQuotes([]);
        setQuoteError(apiFailureText(cause));
      });
    return () => { active = false; };
  }, [signedIn, quoteReload]);

  const currentMarket = useMemo(
    () => MARKETS.find((market) => market.symbol === symbol) ?? MARKETS[0],
    [symbol],
  );
  const recentCandles = chart?.candles.slice(-24) ?? [];
  const terminalWatchlistQuotes = useMemo(() => {
    const sorted = [...quotes];
    if (terminalWatchlistTab === 'Top Gainers') return sorted.sort((a, b) => b.change - a.change);
    if (terminalWatchlistTab === 'Top Losers') return sorted.sort((a, b) => a.change - b.change);
    return sorted;
  }, [quotes, terminalWatchlistTab]);
  const visibleMarketQuotes = terminalWatchlistQuotes.filter((quote) => marketMatchesCategory(quote.symbol, marketCategory));
  const lastCandle = chart?.candles.at(-1);
  const latestSimulationCandle = simulationChart?.candles.at(-1);
  const previousCandle = chart?.candles.at(-2);
  const barChange = lastCandle && previousCandle && previousCandle.close !== 0
    ? ((lastCandle.close - previousCandle.close) / previousCandle.close) * 100
    : null;
  const activeList = watchlists[0];
  const savedWatchlistItems = watchlists.flatMap((list) => list.items.map((item) => ({ ...item, listId: list.id })));
  const watchlistMoverQuotes = [...quotes].sort((a, b) => {
    if (watchlistMoverTab === 'Losers') return a.change - b.change;
    return b.change - a.change;
  });
  const strategyPerformanceRows = Object.values(strategy?.performance ?? {});
  const largestStrategySample = strategyPerformanceRows.reduce<typeof strategyPerformanceRows[number] | null>(
    (largest, row) => !largest || (row.n ?? 0) > (largest.n ?? 0) ? row : largest,
    null,
  );
  const backtestTradeCount = largestStrategySample?.n ?? 0;
  const engineWinRate = largestStrategySample?.win_rate ?? null;
  const isWatched = activeList?.items.some((item) => item.symbol.replace('/', '').toUpperCase() === symbol);

  function addToWatchlist() {
    setActionError('');
    setWatchlistError('');
    void (async () => {
      try {
        let list = watchlists[0];
        if (!list) {
          list = await post<Watchlist>('/v1/watchlists', { name: 'My Watchlist' });
        }
        await post(`/v1/watchlists/${encodeURIComponent(list.id)}/items`, { symbol, timeframe });
        setWatchlistReload((count) => count + 1);
      } catch (cause) {
        setWatchlistError(`Could not save this watchlist item: ${apiFailureText(cause)}`);
      }
    })();
  }

  async function removeWatchlistItem(listId: string, itemId: string) {
    setActionError('');
    setWatchlistError('');
    try {
      await request(`/v1/watchlists/${encodeURIComponent(listId)}/items/${encodeURIComponent(itemId)}`, { method: 'DELETE' });
      setWatchlists((lists) => lists.map((list) => list.id === listId
        ? { ...list, items: list.items.filter((item) => item.id !== itemId) }
        : list));
    } catch (cause) {
      setWatchlistError(`Could not remove watchlist item: ${apiFailureText(cause)}`);
    }
  }

  function exportWatchlist() {
    const csvRows = [
      ['Symbol', 'Name', 'Last price', '1h change'].map(csvCell).join(','),
      ...savedWatchlistItems.map((item) => {
        const market = marketFor(item.symbol);
        const quote = quotes.find((current) => current.symbol === item.symbol.replace('/', '').toUpperCase());
        return [market.label, market.name, quote ? String(quote.price) : '', quote ? `${quote.change.toFixed(2)}%` : ''].map(csvCell).join(',');
      }),
    ];
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([csvRows.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    link.href = url;
    link.download = 'zentrade-watchlist.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function explainChart() {
    if (!chart?.candles.length || chartSource !== 'api') {
      setActionError('Live chart data is required for a grounded technical explanation.');
      return;
    }
    setBusy(true);
    setActionError('');
    setExplanation(null);
    try {
      const response = await post<ExplainResult>('/v1/chart/explain', {
        symbol,
        tf: timeframe,
        to: lastCandle?.time,
        question: 'Explain the chart in beginner-friendly language.',
      });
      if (!response.text?.trim()) throw new Error('The AI tutor returned an empty explanation.');
      setExplanation({
        text: response.text,
        ai: response.ai,
        lookahead: false,
        as_of: response.as_of ?? lastCandle?.time,
        disclaimer: response.disclaimer ?? 'Technical analysis is educational, not financial advice.',
      });
    } catch (cause) {
      setActionError(`AI chart explanation failed: ${apiFailureText(cause)}`);
    } finally {
      setBusy(false);
    }
  }

  async function sendAssistantMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = assistantQuestion.trim();
    if (!question || busy) return;
    setAssistantMessages((messages) => [...messages, { role: 'user', text: question }]);
    setAssistantQuestion('');
    setBusy(true);
    setActionError('');
    try {
      const usesChartContext = chartSource === 'api' && Boolean(chart?.candles.length) && asksAboutDisplayedChart(question, currentMarket);
      const response = usesChartContext && chart
        ? await post<ExplainResult>('/v1/chart/explain', {
            symbol,
            tf: timeframe,
            to: lastCandle?.time,
            question,
          })
        : await post<TutorAnswerResponse>('/v1/tutor/ask', { question });
      const reply = response.text;
      if (!reply?.trim()) throw new Error('The AI tutor returned an empty reply.');
      const metadata = usesChartContext && 'ai' in response
        ? `${response.ai?.status === 'available' ? 'AI explanation' : 'Deterministic TAE explanation'} · ${formatTimestamp(response.as_of)} UTC`
        : response.degraded
          ? 'Glossary fallback · AI provider unavailable'
          : `${response.cached ? 'Cached · ' : ''}AI tutor API`;
      setAssistantMessages((messages) => [...messages, {
        role: 'assistant',
        text: reply,
        metadata: `${metadata} · ${response.disclaimer}`,
      }]);
    } catch (cause) {
      const detail = apiFailureText(cause);
      setActionError(`AI tutor request failed: ${detail}`);
      setAssistantMessages((messages) => [...messages, {
        role: 'assistant',
        text: `The AI API request failed: ${detail}. Open API Lab to run the safe connection checks.`,
      }]);
    } finally {
      setBusy(false);
    }
  }

  async function runStrategies() {
    if (!chart?.candles.length || chartSource !== 'api') {
      setActionError('Live chart data is required to run strategy analysis.');
      return;
    }
    setStrategyLoading(true);
    setActionError('');
    setStrategyAiAnswer('');
    setStrategyAiError('');
    try {
      const candles = toStrategyCandles(chart);
      const body = selectedStrategyTemplate
        ? { candles, tf: timeframe, only: [selectedStrategyTemplate] }
        : { candles, tf: timeframe };
      const result = await post<StrategyResult>('/v1/strategies', body);
      setStrategy({ ...result, symbol });
    } catch (cause) {
      setActionError(`Strategy API request failed: ${apiFailureText(cause)}`);
    } finally {
      setStrategyLoading(false);
    }
  }

  async function reviewAllStrategiesWithAI() {
    if (!chart?.candles.length || chartSource !== 'api') {
      setStrategyAiError('Live chart data is required to run a grounded strategy review.');
      return;
    }
    setStrategyLoading(true);
    setStrategyAiLoading(true);
    setStrategyAiAnswer('');
    setStrategyAiError('');
    setActionError('');
    try {
      const report = await post<StrategyResult>('/v1/strategies', {
        candles: toStrategyCandles(chart),
        tf: timeframe,
      });
      const result = { ...report, symbol };
      setStrategy(result);
      const response = await post<TutorAnswerResponse>('/v1/tutor/signal', {
        facts: buildStrategyReviewFacts(result, symbol, timeframe, 'api'),
      });
      if (!response.text?.trim()) throw new Error('The AI tutor returned an empty strategy review.');
      setStrategyAiAnswer(response.text);
    } catch (cause) {
      setStrategyAiError(`AI strategy review failed: ${apiFailureText(cause)}`);
    } finally {
      setStrategyLoading(false);
      setStrategyAiLoading(false);
    }
  }

  async function syncCalendar() {
    setCalendarSyncing(true);
    setCalendarError('');
    try {
      await post('/v1/calendar/sync', { from: calendarFrom, to: calendarTo });
      setCalendarReload((count) => count + 1);
    } catch (cause) {
      setCalendarError(`Could not refresh calendar events: ${apiFailureText(cause)}`);
    } finally {
      setCalendarSyncing(false);
    }
  }

  async function saveCalendarSubscription(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCalendarSubscriptionSaving(true);
    setCalendarSubscriptionError('');
    try {
      const saved = await request<CalendarSubscription>('/v1/calendar/subscription', {
        method: 'PUT',
        body: JSON.stringify(calendarSubscription),
      });
      setCalendarSubscription(saved);
    } catch (cause) {
      setCalendarSubscriptionError(`Could not save calendar preference: ${apiFailureText(cause)}`);
    } finally {
      setCalendarSubscriptionSaving(false);
    }
  }

  async function markNotificationRead(id: string) {
    setNotificationsError('');
    const notification = notificationItems.find((item) => item.id === id);
    if (notification && !notification.readAt) {
      try {
        await request(`/v1/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
      } catch (cause) {
        setNotificationsError(`Could not update notification: ${apiFailureText(cause)}`);
        return;
      }
      setNotificationItems((items) => items.map((item) => item.id === id ? { ...item, readAt: new Date().toISOString() } : item));
      setUnreadNotifications((count) => Math.max(0, count - 1));
    }
  }

  async function markAllNotificationsRead() {
    setNotificationsError('');
    try {
      await post('/v1/notifications/read-all', {});
    } catch (cause) {
      setNotificationsError(`Could not mark notifications read: ${apiFailureText(cause)}`);
      return;
    }
    setNotificationItems((items) => items.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })));
    setUnreadNotifications(0);
  }

  async function askTutor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = tutorQuestion.trim();
    if (!question || busy) return;
    setBusy(true);
    setActionError('');
    try {
      const response = await post<TutorAnswerResponse>('/v1/tutor/ask', { question });
      if (!response.text?.trim()) throw new Error('The AI tutor returned an empty reply.');
      setTutorAnswer(`${response.text}\n\n${response.degraded ? 'Glossary fallback · AI provider unavailable.' : `${response.cached ? 'Cached · ' : ''}AI tutor API.`} ${response.disclaimer}`);
      setTutorQuestion('');
    } catch (cause) {
      setActionError(`AI tutor request failed: ${apiFailureText(cause)}`);
    } finally {
      setBusy(false);
    }
  }

  async function simulateTrade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const entry = Number(simulationEntry);
    const stop = Number(simulationStop);
    const target = simulationTarget.trim() ? Number(simulationTarget) : undefined;
    const balance = Number(riskBalance);
    const riskPct = Number(riskPercent);
    const assumedWinRate = Number(winRate) / 100;
    if (![entry, stop, balance, riskPct, assumedWinRate].every(Number.isFinite)
      || (target !== undefined && !Number.isFinite(target))) {
      setActionError('Enter finite numeric trade levels and risk assumptions before running the simulation.');
      return;
    }
    setBusy(true);
    setActionError('');
    setSimulation(null);
    setSimulationStages([
      { id: 'validate', label: 'Validate trade inputs', status: 'pending' },
      { id: 'market-data', label: 'Load market data', status: 'pending' },
      { id: 'tae', label: 'Run TAE analysis and risk scenarios', status: 'pending' },
    ]);
    const timeframeSeconds: Record<string, number> = {
      '1m': 60, '5m': 300, '15m': 900, '30m': 1800,
      '1h': 3600, '4h': 14400, '1d': 86400, '1w': 604800,
    };
    const higherTimeframes = Object.keys(timeframeSeconds)
      .filter((candidate) => timeframeSeconds[candidate] > timeframeSeconds[timeframe])
      .slice(0, 2);
    let receivedReport = false;
    try {
      await postEventStream('/v1/simulator/analyze/stream', {
        symbol: simulationSymbol,
        direction,
        entry,
        stop,
        ...(target !== undefined ? { take_profit: target } : {}),
        balance,
        risk_mode: 'risk_pct',
        risk_pct: riskPct,
        win_rate: assumedWinRate,
        tf: timeframe,
        htfs: higherTimeframes,
        bars: 800,
        refresh: true,
      }, (event) => {
        if (event.event === 'stage' && event.data && typeof event.data === 'object') {
          const stage = event.data as Partial<SimulationStage>;
          if (typeof stage.id === 'string' && typeof stage.label === 'string'
            && (stage.status === 'running' || stage.status === 'complete')) {
            setSimulationStages((current) => current.map((item) => item.id === stage.id
              ? { ...item, label: stage.label!, status: stage.status! }
              : item));
          }
        } else if (event.event === 'complete') {
          if (!isSimulationResult(event.data)) throw new Error('The TAE service returned an invalid simulation report.');
          receivedReport = true;
          setSimulation(event.data);
          setSimulationStages((current) => current.map((stage) => ({ ...stage, status: 'complete' })));
        } else if (event.event === 'error') {
          const error = event.data && typeof event.data === 'object'
            ? (event.data as Record<string, unknown>).message
            : undefined;
          throw new Error(typeof error === 'string' ? error : 'The TAE simulation failed.');
        }
      });
      if (!receivedReport) throw new Error('The TAE service ended the progress stream without a report.');
    } catch (cause) {
      setActionError(`Technical simulation failed: ${apiFailureText(cause)}`);
      setSimulationStages((current) => current.map((stage) => stage.status === 'running'
        ? { ...stage, status: 'pending' }
        : stage));
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setActionError('');
    try {
      await post('/v1/auth/logout', {});
      clearSession();
      setSignedIn(false);
      setWatchlists([]);
      setChart(null);
      setChartSource('unavailable');
      setChartError('');
      setQuotes([]);
      setNotificationItems([]);
      setUnreadNotifications(0);
      setRecoveryCodes([]);
    } catch (cause) {
      setActionError(`Could not securely revoke this session: ${errorText(cause)}`);
    }
  }

  if (!sessionReady) {
    return <main className="app-loading"><span className="spinner" /> Restoring secure session…</main>;
  }
  if (!signedIn) {
    return (
      <>
        {startupError && authScreen && <div className="startup-error" role="alert">API connection: {startupError}</div>}
        {authScreen
          ? <AuthScreen initialScreen={authScreen} onAuthenticated={acceptSession} onBackToLanding={() => setAuthScreen(null)} />
          : <LandingPage onSignIn={setAuthScreen} />}
      </>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand brand-sidebar"><span className="brand-mark"><i /><i /><i /><i /></span><span>ZenTrade</span></div>
        <nav className="side-nav" aria-label="Main navigation">
          <div className="nav-caption">WORKSPACE</div>
          {NAV.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" className={`nav-item ${activePage === id ? 'active' : ''}`} onClick={() => { if (id === 'chart') setSymbol('XAUUSD'); navigateToPage(id); }}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>{id === 'alerts' && unreadNotifications > 0 && <span className="notification-count">{unreadNotifications}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <div className="upgrade-card">
          <div className="upgrade-gem">✦</div>
          <strong>Trade with a plan</strong>
          <p>Use analysis as context—not a promise of performance.</p>
          <button type="button" onClick={() => setActiveTab('simulator')}>Open risk tools <ArrowRight size={14} /></button>
        </div>
        <div className="account-row">
          <div className="avatar">Z</div>
          <div className="account-text"><strong>Secure account</strong><span>Protected session</span></div>
          <button className="icon-button" type="button" onClick={() => void signOut()} title="Sign out" aria-label="Sign out"><LogOut size={17} /></button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="global-search">
            <Search size={17} />
            <input
              aria-label="Search markets"
              placeholder="Search for assets, pairs or markets..."
              value={globalSearch}
              onChange={(event) => {
                setGlobalSearch(event.target.value);
                const match = MARKETS.find((market) =>
                  `${market.label} ${market.name}`.toLowerCase().includes(event.target.value.toLowerCase()),
                );
                if (match && event.target.value) setSymbol(match.symbol);
              }}
            />
            <kbd>⌘ K</kbd>
          </div>
          <div className="topbar-actions">
            <span className="demo-mode-badge">{chartSource === 'api' ? 'MARKET API' : 'DATA UNAVAILABLE'}</span>
            <button className="header-icon-button" type="button" title="Theme" aria-label="Theme"><Sun size={18} /></button>
            <button className="header-icon-button notification-button" type="button" title="Notifications" onClick={() => setActiveTab('notifications')}><Bell size={17} />{unreadNotifications > 0 && <span>{unreadNotifications}</span>}</button>
            <button className="deposit-button" type="button" onClick={() => setActiveTab('simulator')}>Risk simulator</button>
          </div>
        </header>

        <div className="market-strip">
          {MARKETS.filter((market) => MARKET_TICKER_SYMBOLS.includes(market.symbol)).map((market) => {
            const quote = quotes.find((item) => item.symbol === market.symbol);
            return (
              <button type="button" className={`ticker-card ${symbol === market.symbol ? 'selected' : ''}`} key={market.symbol} onClick={() => { setSymbol(market.symbol); setActiveTab('markets'); }}>
                <span className={`ticker-icon ${market.category.toLowerCase()} ${market.symbol === 'BTCUSD' ? 'btc' : market.symbol === 'XAUUSD' ? 'gold' : ''}`}>{market.icon}</span>
                <span className="ticker-text"><strong>{market.label}</strong><span>{quote ? `${quote.source} · ${formatPrice(quote.price)}` : 'Market data pending'}</span></span>
                {quote && <span className={`ticker-change ${quote.change >= 0 ? 'positive' : 'negative'}`}>{quote.change >= 0 ? '+' : ''}{quote.change.toFixed(2)}%</span>}
                {quote && <MiniSparkline values={quote.sparkline} positive={quote.change >= 0} />}
              </button>
            );
          })}
        </div>

        <div className="demo-data-banner"><span><Activity size={14} /> {chartSource === 'api' ? 'PROVIDER DATA' : 'LIVE DATA UNAVAILABLE'}</span><p>{chartError || quoteError ? `${chartError || quoteError} No synthetic market values are substituted.` : chartSource === 'api' ? 'Charts use provider candles through the authenticated market API. Other pages use their own configured backend endpoints.' : 'Waiting for provider-backed chart data; unavailable values are not synthesized.'}</p></div>

        <section className={`page-heading ${activePage === 'ai-analysis' ? 'analysis-heading-hidden' : ''} ${activePage === 'watchlist' ? 'watchlist-heading-hidden' : ''} ${activePage === 'portfolio' ? 'portfolio-heading-hidden' : ''} ${activePage === 'strategy-lab' || activePage === 'alerts' || activePage === 'news' || activePage === 'screener' || activePage === 'chart' ? 'custom-heading-hidden' : ''}`}>
          <div>
            <div className="eyebrow green-eyebrow"><span className="status-dot" /> MARKET WORKSPACE</div>
            <h1>{pageTitle(activeTab, activePage)}</h1>
            <p>{pageSubtitle(activeTab, activePage)}</p>
          </div>
          <div className="page-heading-actions">
            {activeTab === 'markets' && activePage !== 'screener' && (
              <>
                <select className="heading-select" aria-label="Exchange" defaultValue="All exchanges"><option>All exchanges</option><option>Crypto</option><option>Forex</option><option>Stocks</option></select>
                <select className="heading-select" aria-label="Currency" defaultValue="USD"><option>USD</option><option>EUR</option><option>GBP</option></select>
              </>
            )}
            <button className="secondary-button refresh-button" type="button" disabled={chartLoading} onClick={() => { setChartError(''); setChartReload((count) => count + 1); setQuoteReload((count) => count + 1); }}>
              <RefreshCw size={15} className={chartLoading ? 'spin-icon' : ''} /> Refresh data
            </button>
            <button className={`secondary-button watch-action ${isWatched ? 'is-watched' : ''}`} type="button" disabled={busy || isWatched} onClick={() => void addToWatchlist()}>
              {isWatched ? <Check size={16} /> : <Star size={16} />} {isWatched ? 'In watchlist' : 'Add to watchlist'}
            </button>
          </div>
        </section>

        {actionError && <div className="inline-alert" role="alert">{actionError}<button type="button" aria-label="Dismiss" onClick={() => setActionError('')}>×</button></div>}
        {activeTab === 'api-lab' && <ApiLab />}
        {activeTab === 'overview' && (
          <div className="dashboard-grid">
            <section className="panel chart-panel">
              <div className="panel-heading chart-heading">
                <div className="instrument-heading">
                  <span className="instrument-icon">{currentMarket.icon}</span>
                  <div><h2>{currentMarket.label}</h2><p>{currentMarket.name} · {timeframe} chart</p></div>
                </div>
                <div className="timeframe-tabs" role="group" aria-label="Chart timeframe">
                  {TIMEFRAMES.map((tf) => <button key={tf} type="button" className={tf === timeframe ? 'chosen' : ''} onClick={() => setTimeframe(tf)}>{tf}</button>)}
                </div>
              </div>
              <div className="chart-toolbar">
                <span><span className="chart-live-dot" /> {chartSource === 'api' ? 'MARKET API DATA' : 'DATA UNAVAILABLE'}</span>
                <span>{chartSource === 'api' ? `${chart?.candles.length ?? 0} candles · UTC` : 'No candle data loaded'}</span>
              </div>
              <ChartPanel data={chart} loading={chartLoading} />
              <CalendarChartContext events={chart?.economicEvents ?? []} onOpenCalendar={() => setActiveTab('calendar')} />
              {chartError && <div className="chart-error" role="alert"><strong>Market data unavailable</strong><span>{chartError}</span></div>}
              <div className="chart-footer">
                <span>{chart?.attribution ?? 'Charts powered by TradingView Lightweight Charts.'}</span>
                <span>{chartSource === 'api' ? formatAsOf(chart?.provenance) : 'Market timestamp unavailable'}</span>
              </div>
            </section>

            <section className="panel analysis-panel">
              <div className="panel-heading"><div><p className="panel-kicker"><Sparkles size={14} /> MARKET API</p><h2>Market overview</h2></div><span className="tag-neutral">{chartSource === 'api' ? 'Provider data' : 'Unavailable'}</span></div>
              <div className="trend-callout">
                <span className={`trend-mark ${isBullish(chart?.summary.trend) ? 'up' : ''}`}>{isBullish(chart?.summary.trend) ? <ArrowUpRight size={19} /> : <Activity size={18} />}</span>
                <div><strong>{chart?.summary.trend ? friendlyTrend(chart.summary.trend) : 'Awaiting analysis'}</strong><span>Deterministic trend context</span></div>
              </div>
              <div className="metric-list">
                <div><span>Last close</span><strong>{lastCandle ? formatPrice(lastCandle.close) : '—'}</strong></div>
                <div><span>Previous bar change</span><strong className={barChange === null ? '' : barChange >= 0 ? 'positive' : 'negative'}>{barChange === null ? '—' : `${barChange >= 0 ? '+' : ''}${barChange.toFixed(2)}%`}</strong></div>
                <div><span>ATR</span><strong>{chart?.summary.atr ? formatPrice(chart.summary.atr) : '—'}</strong></div>
              </div>
              <div className="disclaimer"><ShieldCheck size={15} /> No forecast or return is guaranteed. Educational context only.</div>
              <button className="text-arrow" type="button" disabled={busy || chartLoading || !chart} onClick={() => void explainChart()}>
                {busy ? 'Preparing explanation…' : 'Explain this chart'} <ArrowRight size={15} />
              </button>
              {explanation && <div className="explanation-preview"><strong>AI chart explanation</strong><p>{explanation.ai?.answer || explanation.text || 'No explanation was returned.'}</p><small>{explanation.disclaimer} · Grounded in the selected provider chart.</small>{explanation.lookahead === false && <small>As of {formatTimestamp(explanation.as_of)} · No later candles used</small>}</div>}
            </section>

            <section className="panel watchlist-panel">
              <div className="panel-heading"><div><p className="panel-kicker"><Star size={14} /> YOUR MARKETS</p><h2>Watchlist</h2></div><button className="small-link" type="button" onClick={() => setActiveTab('watchlist')}>View all <ArrowRight size={13} /></button></div>
              {watchlistError && <p className="muted-error">{watchlistError}</p>}
              <WatchlistRows lists={watchlists} onSelect={(item) => { setSymbol(item.symbol.replace('/', '').toUpperCase()); setTimeframe(item.timeframe); setActiveTab('markets'); }} onRemove={(listId, itemId) => void removeWatchlistItem(listId, itemId)} />
            </section>

            <section className="panel signal-panel">
              <div className="panel-heading"><div><p className="panel-kicker"><TrendingUp size={14} /> DATA PROVENANCE</p><h2>Analysis quality</h2></div></div>
              <div className="quality-row"><div className="quality-icon"><ShieldCheck size={19} /></div><div><strong>{chartSource === 'api' ? 'Market API source' : 'Market source unavailable'}</strong><span>{chartSource === 'api' ? String(chart?.provenance.source ?? chart?.provenance.provider ?? 'Provider details unavailable') : 'No local sample data is used as a fallback.'}</span></div></div>
              <div className="quality-row"><div className="quality-icon"><Clock3 size={18} /></div><div><strong>Market data timestamp</strong><span>{chartSource === 'api' ? formatAsOf(chart?.provenance) : 'Unavailable'}</span></div></div>
              <div className="quality-foot">{chartSource === 'api' ? 'Analysis uses the selected provider-backed market candles.' : 'Analysis is disabled until provider-backed candles are available.'}</div>
            </section>
          </div>
        )}

        {activeTab === 'markets' && activePage !== 'screener' && (
          <>
            {activePage !== 'chart' && <nav className="market-category-tabs" aria-label="Market categories">
              {['All Markets', 'Forex', 'Crypto', 'Stocks', 'Commodities', 'Indices'].map((category) => (
                <button type="button" key={category} className={marketCategory === category ? 'active' : ''} onClick={() => setMarketCategory(category)}>{category}</button>
              ))}
            </nav>}
            <div className={`terminal-grid ${activePage === 'chart' ? 'gold-terminal-grid' : ''}`}>
              <section className="terminal-watchlist panel">
                <div className="terminal-panel-heading"><div className="terminal-watchlist-tabs">{['Watchlist', 'Top Gainers', 'Top Losers'].map((tab) => <button type="button" key={tab} className={terminalWatchlistTab === tab ? 'selected' : ''} onClick={() => setTerminalWatchlistTab(tab)}>{tab}</button>)}</div><button type="button" aria-label="Add instrument" onClick={() => void addToWatchlist()}><Star size={15} /></button></div>
                <div className="terminal-table-head"><span>Symbol</span><span>Price</span><span>1h</span></div>
                {visibleMarketQuotes.map((market) => {
                  return (
                    <button type="button" className={`terminal-instrument-row ${symbol === market.symbol ? 'selected' : ''}`} key={market.symbol} onClick={() => setSymbol(market.symbol)}>
                      <span className="terminal-symbol"><b className="mini-market-icon">{market.icon}</b><span>{market.label}</span></span>
                      <strong>{formatPrice(market.price)}</strong>
                      <span className={market.change >= 0 ? 'positive' : 'negative'}>{market.change >= 0 ? '+' : ''}{market.change.toFixed(2)}%</span>
                    </button>
                  );
                })}
                {visibleMarketQuotes.length === 0 && <div className="market-category-empty"><strong>{marketCategory}</strong><span>No provider-backed quotes are currently available.</span><small>Try again after the market API is available.</small></div>}
              </section>
              <section className="panel terminal-chart">
                <div className={`panel-heading chart-heading ${activePage === 'chart' ? 'gold-chart-heading' : ''}`}>
                  <div className="instrument-heading"><span className="instrument-icon">{currentMarket.icon}</span><div><h2>{currentMarket.label}</h2><p>{currentMarket.name} · {timeframe}</p></div></div>
                  <div className="timeframe-tabs" role="group" aria-label="Chart timeframe">{TIMEFRAMES.map((tf) => <button key={tf} type="button" className={tf === timeframe ? 'chosen' : ''} onClick={() => setTimeframe(tf)}>{tf}</button>)}</div>
                  {activePage === 'chart' && <div className="gold-chart-actions"><span className="plain-chart-badge">Read-only market data</span><button type="button" disabled title="Broker execution is not connected">Buy unavailable</button><button type="button" disabled title="Broker execution is not connected">Sell unavailable</button></div>}
                </div>
                <div className="chart-toolbar"><span><span className="chart-live-dot" /> {chartSource === 'api' ? 'MARKET API DATA' : 'DATA UNAVAILABLE'}</span><span>{activePage === 'chart' ? 'Indicators hidden · plain chart' : `${chart?.candles.length ?? 0} provider candles`}</span></div>
                <ChartPanel data={chart} loading={chartLoading} />
                {chartError && <div className="chart-error" role="alert"><strong>Market data unavailable</strong><span>{chartError}</span></div>}
                <div className="chart-footer"><span>{chart?.attribution ?? 'No market data available'}</span><span>{formatAsOf(chart?.provenance)}</span></div>
              </section>

              {activePage === 'chart' ? <AiChatPanel
                messages={assistantMessages}
                question={assistantQuestion}
                onQuestionChange={setAssistantQuestion}
                onSubmit={(event) => void sendAssistantMessage(event)}
                busy={busy}
                compact
                apiStatus={tutorApiStatus}
              /> : <aside className="terminal-details panel">
                <div className="details-instrument">
                  <span className="instrument-icon">{currentMarket.icon}</span>
                  <div><strong>{currentMarket.label}</strong><small>{currentMarket.name}</small></div>
                  <button type="button" aria-label="More options">•••</button>
                </div>
                <div className="details-price">
                  <strong>{lastCandle ? formatPrice(lastCandle.close) : '—'}</strong>
                  <span className={barChange === null ? '' : barChange >= 0 ? 'positive' : 'negative'}>{barChange === null ? 'Change unavailable' : `${barChange >= 0 ? '+' : ''}${barChange.toFixed(2)}%`}</span>
                </div>
                <div className="details-range">
                  <div><span>{timeframe === '1h' ? '24h high' : '24-bar high'}</span><strong>{recentCandles.length ? formatPrice(Math.max(...recentCandles.map((candle) => candle.high))) : '—'}</strong></div>
                  <div><span>{timeframe === '1h' ? '24h low' : '24-bar low'}</span><strong>{recentCandles.length ? formatPrice(Math.min(...recentCandles.map((candle) => candle.low))) : '—'}</strong></div>
                </div>
                <button className="trade-now-button" type="button" disabled={!chart} onClick={() => setActiveTab('simulator')}>Trade Now</button>
                <div className="market-sentiment">
                  <div className="terminal-panel-heading"><h2>Market Sentiment</h2><span>Unavailable</span></div>
                  <div className="sentiment-ring"><div><strong>—</strong><small>Sentiment</small></div></div>
                  <p>No sentiment provider is connected.</p>
                </div>
              </aside>}
            </div>

            <div className="terminal-bottom">
              <section className="panel movers-panel">
                <div className="terminal-panel-heading"><h2>Market Movers</h2><button type="button">Gainers <ChevronDown size={13} /></button></div>
                <div className="movers-table-head"><span>Symbol</span><span>Price</span><span>1h Change</span></div>
                {quotes.slice(0, 4).map((quote) => (
                  <button type="button" className="mover-row" key={quote.symbol} onClick={() => setSymbol(quote.symbol)}>
                    <span><b className="mini-market-icon">{quote.icon}</b>{quote.label}</span>
                    <strong>{formatPrice(quote.price)}</strong>
                    <span className={quote.change >= 0 ? 'positive' : 'negative'}>{quote.change >= 0 ? '+' : ''}{quote.change.toFixed(2)}%</span>
                  </button>
                ))}
              </section>
              <section className="panel calendar-preview">
                <div className="terminal-panel-heading"><h2>Economic Calendar</h2><button type="button" onClick={() => setActiveTab('calendar')}>View all <ArrowRight size={13} /></button></div>
                {calendarEvents.slice(0, 4).map((event) => (
                  <div className="calendar-preview-row" key={event.id}>
                    <time>{new Date(event.eventAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
                    <strong>{event.event}</strong><span className={`impact-badge impact-${event.impact}`}>{event.impact}</span><b>{event.forecast ?? '—'}</b><small>{event.previous ?? '—'}</small>
                  </div>
                ))}
                {calendarEvents.length === 0 && <div className="calendar-empty">{calendarError || 'No calendar events match this date range and filter.'}</div>}
              </section>
              {activePage === 'chart' ? <section className="panel gold-positions-panel">
                <div className="terminal-panel-heading"><h2>Open Positions</h2><button type="button" onClick={() => setActiveTab('simulator')}>Risk simulator <ArrowRight size={13} /></button></div>
                <p>Account positions are unavailable because no brokerage account API is connected.</p>
              </section> : <aside className="ai-promo-card">
                <Sparkles size={20} />
                <h2>Trade Smarter with ZenTrade AI</h2>
                <p>Get grounded market context and educational answers.</p>
                <button type="button" onClick={() => setActiveTab('analysis')}>Try AI Assistant <ArrowRight size={14} /></button>
              </aside>}
            </div>
          </>
        )}

        {activeTab === 'analysis' && (
          <section className="analysis-page">
            <div className="analysis-asset-row">
              <div className="analysis-asset">
                <span className={`analysis-coin ${symbol === 'BTCUSD' ? 'bitcoin' : ''}`}>{currentMarket.icon}</span>
                <div className="analysis-asset-name">
                  <select aria-label="Select analysis market" value={symbol} onChange={(event) => setSymbol(event.target.value)}>
                    {MARKETS.map((market) => <option value={market.symbol} key={market.symbol}>{market.label}</option>)}
                  </select>
                  <span>{currentMarket.name}</span>
                </div>
                <strong className="analysis-live-price">{lastCandle ? formatPrice(lastCandle.close) : '—'}</strong>
                <span className={`analysis-price-change ${barChange === null ? '' : barChange >= 0 ? 'positive' : 'negative'}`}>
                  {barChange === null ? 'Change unavailable' : `${barChange >= 0 ? '+' : ''}${barChange.toFixed(2)}% · ${timeframe}`}
                </span>
              </div>
              <div className="analysis-asset-actions">
                <div className="timeframe-tabs" role="group" aria-label="Chart timeframe">{TIMEFRAMES.map((tf) => <button key={tf} type="button" className={tf === timeframe ? 'chosen' : ''} onClick={() => setTimeframe(tf)}>{tf}</button>)}</div>
                <button className={`secondary-button compact watch-action ${isWatched ? 'is-watched' : ''}`} type="button" disabled={busy || isWatched} onClick={() => void addToWatchlist()}>{isWatched ? <Check size={14} /> : <Star size={14} />}{isWatched ? 'In Watchlist' : 'Add to Watchlist'}</button>
                <button className="analysis-share-button" type="button" aria-label="Refresh market data" onClick={() => { setChartReload((count) => count + 1); setQuoteReload((count) => count + 1); }}><RefreshCw size={16} /></button>
              </div>
            </div>
            <nav className="analysis-section-tabs" aria-label="Analysis sections">
              {['AI Analysis', 'Technical Analysis', 'Sentiment', 'Key Levels', 'Market News'].map((section) => (
                <button type="button" key={section} className={analysisSection === section ? 'active' : ''} onClick={() => setAnalysisSection(section)}>{section}</button>
              ))}
            </nav>
            <div className="analysis-layout">
              <section className="analysis-chart-card panel">
                <div className="analysis-chart-heading">
                  <div><Sparkles size={18} /><div><strong>{analysisSection}</strong><span>{chartSource === 'api' ? 'Market API data' : 'Waiting for market data'}</span></div></div>
                  <span className="live-analysis"><i /> {chartLoading ? 'Updating' : chartSource === 'api' ? 'API Analysis' : 'Unavailable'}</span>
                </div>
                <div className="analysis-chart-tools" aria-label="Chart drawing tools">
                  <button type="button" aria-label="Crosshair"><Crosshair size={17} /></button>
                  <button type="button" aria-label="Trendline"><TrendingUp size={17} /></button>
                  <button type="button" aria-label="Text annotation"><span>T</span></button>
                  <button type="button" aria-label="Indicators"><Activity size={17} /></button>
                  <button type="button" aria-label="Drawing tools"><FileText size={17} /></button>
                  <button type="button" aria-label="Chart settings"><Settings size={17} /></button>
                </div>
                <div className="analysis-chart-content">
                  <div className="analysis-ohlc">
                    <span>{lastCandle ? `O ${formatPrice(lastCandle.open)}` : 'O —'}</span>
                    <span>{lastCandle ? `H ${formatPrice(lastCandle.high)}` : 'H —'}</span>
                    <span>{lastCandle ? `L ${formatPrice(lastCandle.low)}` : 'L —'}</span>
                    <span>{lastCandle ? `C ${formatPrice(lastCandle.close)}` : 'C —'}</span>
                  </div>
                  <ChartPanel data={chart} loading={chartLoading} dark />
                </div>
                {chartError && <div className="chart-error" role="alert"><strong>Market data unavailable</strong><span>{chartError}</span></div>}
                <div className="analysis-chart-attribution">{chartSource === 'api' ? formatAsOf(chart?.provenance) : 'Provider data unavailable'}</div>
              </section>
              <section className="analysis-overview-card panel">
                <div className="analysis-card-heading"><h2>Market Overview</h2><span className={`market-bias ${chart?.summary.trend ? 'has-data' : ''}`}><TrendingUp size={13} />{chart?.summary.trend ? friendlyTrend(chart.summary.trend) : 'Awaiting data'}</span></div>
                <h3>{chart?.summary.trend ? `${currentMarket.label} ${friendlyTrend(chart.summary.trend)} Momentum` : `${currentMarket.label} Analysis`}</h3>
                <p>{lastCandle ? `Last provider close ${formatPrice(lastCandle.close)} on the ${timeframe} timeframe.` : 'Market overview will populate when provider candles are available.'} {chart?.summary.trend ? `Provider-derived trend context: ${friendlyTrend(chart.summary.trend)}.` : ''}</p>
                <div className="analysis-metric-rows">
                  <div><span><Activity size={13} /> Trend</span><strong>{chart?.summary.trend ? friendlyTrend(chart.summary.trend) : '—'}</strong></div>
                  <div><span><Gauge size={13} /> RSI (14)</span><strong>Not provided</strong></div>
                  <div><span><TrendingUp size={13} /> MACD</span><strong>Not provided</strong></div>
                  <div><span><Activity size={13} /> Volatility · ATR</span><strong>{chart?.summary.atr ? formatPrice(chart.summary.atr) : '—'}</strong></div>
                </div>
                <div className="analysis-levels">
                  <h3>Key Levels</h3>
                  <div><span>Support</span><strong>Not available</strong></div>
                  <div><span>Resistance</span><strong>Not available</strong></div>
                </div>
                <small className="analysis-disclaimer"><ShieldCheck size={13} /> Informational context only. Not financial advice.</small>
              </section>
              <AiChatPanel
                messages={assistantMessages}
                question={assistantQuestion}
                onQuestionChange={setAssistantQuestion}
                onSubmit={(event) => void sendAssistantMessage(event)}
                busy={busy}
                apiStatus={tutorApiStatus}
              />
            </div>
            <div className="analysis-bottom-grid">
              <section className="panel analysis-bottom-card">
                <div className="analysis-card-heading"><h2>Technical Indicators</h2><button type="button" onClick={() => setAnalysisSection('Technical Analysis')}>See all <ChevronRight size={14} /></button></div>
                <div className="indicator-summary">
                  <div className="indicator-gauge"><span>{chart?.summary.trend ? friendlyTrend(chart.summary.trend) : '—'}</span><small>Trend</small></div>
                  <div className="indicator-gauge"><span>{chart?.summary.atr ? formatPrice(chart.summary.atr) : '—'}</span><small>ATR</small></div>
                  <div className="indicator-gauge"><span>—</span><small>RSI</small></div>
                </div>
                <p className="indicator-source-note">Only indicators returned by the connected analysis service are displayed.</p>
              </section>
              <section className="panel analysis-bottom-card">
                <div className="analysis-card-heading"><h2>Market Sentiment</h2><button type="button" onClick={() => setAnalysisSection('Sentiment')}>See details <ChevronRight size={14} /></button></div>
                <div className="sentiment-summary"><div className="sentiment-large-ring"><span>—<small>No data</small></span></div><div><strong>Sentiment unavailable</strong><p>No sentiment feed is configured for this market.</p></div></div>
              </section>
              <section className="panel analysis-bottom-card prediction-card">
                <div className="analysis-card-heading"><h2>Forecast</h2><span className="demo-label">Unavailable</span></div>
                <div className="prediction-empty"><span>—</span><p>No forecast is provided by the current analysis service.</p></div>
              </section>
            </div>
          </section>
        )}

        {activeTab === 'strategies' && (
          <section className="strategy-lab-page">
            <header className="strategy-page-heading">
              <span className="strategy-page-icon"><FlaskConical size={24} /></span>
              <div><h2>Strategy Lab</h2><p>Test, optimize and compare strategies against available historical market data.</p></div>
              <div className="strategy-page-actions">
                <div className="strategy-page-tabs">{['All Strategies', 'My Strategies', 'Marketplace'].map((tab) => <button type="button" key={tab} className={strategyView === tab ? 'active' : ''} onClick={() => setStrategyView(tab)}>{tab}</button>)}</div>
                <button className="strategy-create-button" type="button" disabled title="Strategy creation is not supported by the backend">Create Strategy unavailable <Plus size={15} /></button>
              </div>
            </header>

            <div className="strategy-feature-row">
              <button className="strategy-feature-card" type="button" disabled title="Strategy drafting is not supported by the backend"><span className="strategy-feature-icon cyan"><Sparkles size={19} /></span><span><strong>AI Strategy Builder unavailable</strong><small>No strategy-draft endpoint is connected.</small></span><ChevronRight size={16} /></button>
              <button className="strategy-feature-card" type="button" onClick={() => setStrategyView('All Strategies')}><span className="strategy-feature-icon mint"><BarChart3 size={19} /></span><span><strong>Strategy Templates</strong><small>Explore strategy definitions returned by the API.</small></span><ChevronRight size={16} /></button>
              <button className="strategy-feature-card" type="button" onClick={() => document.getElementById('strategy-engine')?.scrollIntoView({ behavior: 'smooth' })}><span className="strategy-feature-icon amber"><Activity size={19} /></span><span><strong>Run Strategy Analysis</strong><small>Run the connected engine on provider-backed chart candles.</small></span><ChevronRight size={16} /></button>
              <button className="strategy-feature-card" type="button" disabled title="Live strategy deployment is not supported"><span className="strategy-feature-icon green"><ArrowUpRight size={19} /></span><span><strong>Deploy Strategy unavailable</strong><small>Live execution is not connected.</small></span><ChevronRight size={16} /></button>
            </div>

            {strategyBuilderOpen && <form className="strategy-builder-panel" onSubmit={(event) => { event.preventDefault(); setSelectedStrategyTemplate('Custom Demo Draft'); setStrategyBuilderOpen(false); }}>
              <div><span className="demo-kicker">DEMO BUILDER</span><h3>Describe your strategy idea</h3><p>This saves a local draft only. It does not generate code or place trades.</p></div>
              <textarea aria-label="Strategy idea" value={strategyDraft} onChange={(event) => setStrategyDraft(event.target.value)} placeholder="Example: follow a moving-average trend and define a maximum risk per setup." maxLength={500} required />
              <button className="strategy-create-button" type="submit" disabled={!strategyDraft.trim()}>Save Demo Draft <ArrowRight size={14} /></button>
              <button className="strategy-close-button" type="button" onClick={() => setStrategyBuilderOpen(false)}>Cancel</button>
            </form>}

            {strategyView !== 'All Strategies' ? (
              <section className="strategy-view-empty">
                <span className="demo-pill">Unavailable</span>
                <h3>{strategyView === 'Marketplace' ? 'Strategy Marketplace' : 'My Strategies'}</h3>
                <p>{strategyView === 'Marketplace' ? 'The backend does not provide a strategy marketplace.' : 'The backend does not provide saved personal strategies.'}</p>
                <button className="secondary-button compact" type="button" onClick={() => setStrategyView('All Strategies')}>Back to All Strategies</button>
              </section>
            ) : (
              <>
                <div className="strategy-lab-main-grid">
                  <section className="strategy-performance-card">
                    <div className="strategy-performance-heading">
                      <div><h3><TrendingUp size={16} /> Strategy Engine</h3><span className="strategy-demo-tag">{strategy ? 'Connected engine results' : 'Run analysis to load engine results'}</span></div>
                    </div>
                    <div className="strategy-kpi-row">
                      <div><span>Chart bars</span><strong>{strategy?.n ?? '—'}</strong></div>
                      <div><span>Strategies evaluated</span><strong>{strategy ? strategyPerformanceRows.length : '—'}</strong></div>
                      <div><span>Trades · largest sample</span><strong>{strategy ? backtestTradeCount : '—'}</strong></div>
                      <div><span>Win rate · largest sample</span><strong>{engineWinRate === null ? '—' : formatRatio(engineWinRate)}</strong></div>
                      <div><span>Average R · largest sample</span><strong>{largestStrategySample?.avg_r === undefined ? '—' : largestStrategySample.avg_r.toFixed(2)}</strong></div>
                    </div>
                    <StrategyPreviewChart />
                    <p className="strategy-data-note">The strategy API does not provide an equity-curve series.</p>
                  </section>
                  <section className="strategy-config-card" id="strategy-engine">
                    <div className="strategy-card-title"><h3><Settings size={16} /> Strategy Analysis</h3><span className="demo-pill">{chartSource === 'api' ? 'Market API data' : 'Data unavailable'}</span></div>
                    <label>Instrument<select value={symbol} onChange={(event) => setSymbol(event.target.value)}>{MARKETS.map((market) => <option value={market.symbol} key={market.symbol}>{market.label}</option>)}</select></label>
                    <label>Timeframe<select value={timeframe} onChange={(event) => setTimeframe(event.target.value)}>{TIMEFRAMES.map((tf) => <option value={tf} key={tf}>{tf}</option>)}</select></label>
                    <label>Strategy to run<select value={selectedStrategyTemplate} onChange={(event) => { setSelectedStrategyTemplate(event.target.value); setStrategyTemplateError(''); }}><option value="">All registered strategies</option>{strategyTemplates.map((template) => <option value={template.id} key={template.id}>{template.name}</option>)}</select></label>
                    {strategyTemplateError && <small className="muted-error" role="status">{strategyTemplateError}</small>}
                    <label>Data window<input type="text" readOnly value={`${chart?.candles.length ?? 0} candles · ${chartSource === 'api' ? 'Market API' : 'Unavailable'}`} /></label>
                    <button className="strategy-run-button" type="button" disabled={strategyLoading || chartLoading || !chart} onClick={() => void runStrategies()}>{strategyLoading ? <span className="spinner" /> : <Activity size={15} />} Run Strategy Analysis <ArrowRight size={14} /></button>
                    <small>Runs the connected strategy engine on provider-backed candles. It does not place trades.</small>
                  </section>
                </div>

                {chartError && <div className="chart-error" role="alert"><strong>Provider chart unavailable</strong><span>{chartError}</span></div>}
                {strategy && <section className="strategy-engine-result">
                  <div className="strategy-engine-result-heading">
                    <div><span className="demo-kicker">STRATEGY ENGINE</span><h3>Strategy Engine Results</h3></div>
                    <div className="strategy-engine-result-actions">
                      <span>{strategy.stances?.length ?? 0} stances · {backtestTradeCount} trades in largest sample</span>
                      <button className="secondary-button compact" type="button" disabled={strategyAiLoading || strategyLoading || chartLoading || !chart} onClick={() => void reviewAllStrategiesWithAI()}>
                        {strategyAiLoading ? <span className="spinner" /> : <Sparkles size={14} />} Ask AI to compare all
                      </button>
                    </div>
                  </div>
                  <StrategyCard result={strategy} />
                  <div className="strategy-ai-review" aria-live="polite">
                    <div className="strategy-ai-review-heading"><Sparkles size={15} /><strong>AI Strategy Review</strong></div>
                    {strategyAiLoading && <p className="strategy-ai-review-status">Running the full strategy library and requesting an evidence-based explanation…</p>}
                    {strategyAiError && <p className="strategy-ai-review-error" role="alert">{strategyAiError}</p>}
                    {strategyAiAnswer && <p className="strategy-ai-review-answer">{strategyAiAnswer}</p>}
                    <small>Grounded in all calculated strategy results. Strategy rule definitions are not sent to the AI provider; this is contextual analysis, not model fine-tuning or a trade instruction.</small>
                  </div>
                </section>}

                <div className="strategy-lab-bottom-grid">
                  <section className="strategy-popular-card">
                    <div className="strategy-card-title"><h3><FlaskConical size={15} /> Registered Strategies</h3><span className="strategy-demo-tag">Strategy API</span></div>
                    <div className="strategy-template-grid">
                      {strategyTemplates.map((template) => <article className="strategy-template" key={template.id}><span className="strategy-template-symbol"><FlaskConical size={18} /></span><strong>{template.name}</strong><small>{template.description}</small><button type="button" onClick={() => {
                        setSelectedStrategyTemplate(template.id);
                        setStrategyTemplateError('');
                      }}>Select Strategy</button></article>)}
                      {!strategyTemplates.length && <p className="strategy-insight-empty">No registered strategy templates were returned by the API.</p>}
                    </div>
                  </section>
                  <section className="strategy-insights-card">
                    <div className="strategy-card-title"><h3><Sparkles size={15} /> Strategy Insights</h3><span className="demo-pill">Engine</span></div>
                    {strategy?.arbitration?.verdict ? <><div className="strategy-insight-call"><span className="insight-gauge">{formatRatio(strategy.arbitration.verdict.conviction)}<small>Engine</small></span><div><strong>{strategy.arbitration.verdict.call}</strong><p>{strategy.arbitration.verdict.reason ?? 'Strategy engine conclusion.'}</p></div></div><ul><li>Calculated from {strategy.n ?? 0} candles</li><li>Research output only; not a trade instruction</li></ul></> : <div className="strategy-insight-empty">Run strategy analysis to see the engine’s result for this market.</div>}
                  </section>
                  <section className="strategy-conditions-card">
                    <div className="strategy-card-title"><h3><BarChart3 size={15} /> Market Conditions</h3><span className="demo-pill">{chart?.summary.trend ? friendlyTrend(chart.summary.trend) : 'Awaiting data'}</span></div>
                    <div><span><Activity size={13} /> Trend</span><strong>{chart?.summary.trend ? friendlyTrend(chart.summary.trend) : '—'}</strong></div>
                    <div><span><TrendingUp size={13} /> ATR</span><strong>{chart?.summary.atr ? formatPrice(chart.summary.atr) : '—'}</strong></div>
                    <div><span><Clock3 size={13} /> Source</span><strong>{String(chart?.provenance?.source ?? '—')}</strong></div>
                    <p>Conditions are derived from the selected instrument’s loaded chart data.</p>
                  </section>
                </div>
              </>
            )}
          </section>
        )}

        {activeTab === 'simulator' && (
          <div className="simulator-layout">
            <section className="panel simulation-market-chart">
              <div className="panel-heading">
                <div>
                  <p className="panel-kicker"><Activity size={14} /> PROVIDER MARKET DATA · ADVANCED CHARTS</p>
                  <h2>{marketFor(simulationSymbol).label} · {timeframe}</h2>
                </div>
                <div className="simulation-chart-actions">
                  <span>{simulationChartRefreshing ? 'Updating…' : 'Auto-refreshes every 60s'}</span>
                  <button type="button" className="secondary-button compact" disabled={simulationChartLoading || simulationChartRefreshing} onClick={() => setSimulationChartReload((count) => count + 1)}>
                    <RefreshCw size={14} /> Refresh
                  </button>
                </div>
              </div>
              <div className="timeframe-tabs simulation-timeframe-tabs" role="group" aria-label="Simulation chart timeframe">
                {TIMEFRAMES.map((tf) => <button key={tf} type="button" className={tf === timeframe ? 'chosen' : ''} onClick={() => setTimeframe(tf)}>{tf}</button>)}
              </div>
              {simulationChartError && <div className="chart-error" role="alert">{simulationChartError}</div>}
              {latestSimulationCandle && <div className="simulation-candle-info" aria-label="Latest candle OHLC">
                <span>Latest candle · {new Date(latestSimulationCandle.time * 1000).toLocaleString()}</span>
                <span>O <strong>{formatPrice(latestSimulationCandle.open)}</strong></span>
                <span>H <strong>{formatPrice(latestSimulationCandle.high)}</strong></span>
                <span>L <strong>{formatPrice(latestSimulationCandle.low)}</strong></span>
                <span>C <strong>{formatPrice(latestSimulationCandle.close)}</strong></span>
              </div>}
              <AdvancedChartPanel
                data={simulationChart}
                loading={simulationChartLoading}
                height={500}
                riskReward={{
                  entry: simulationEntry.trim() ? Number(simulationEntry) : null,
                  stop: simulationStop.trim() ? Number(simulationStop) : null,
                  target: simulationTarget.trim() ? Number(simulationTarget) : null,
                  direction,
                }}
                onRiskRewardLevelsChange={({ entry, stop, target }) => {
                  setSimulationEntry(String(entry));
                  setSimulationStop(String(stop));
                  setSimulationTarget(String(target));
                }}
              />
              <div className="simulation-chart-foot">
                <span>{simulationChart?.attribution ?? 'Waiting for provider chart data'}</span>
                <span>{formatAsOf(simulationChart?.provenance)}</span>
                <small>Provider updates are polled while this page is open; this is not a tick-by-tick stream.</small>
              </div>
            </section>
            <section className="panel feature-panel">
              <div className="feature-title"><span className="feature-icon"><Gauge size={21} /></span><div><p className="panel-kicker">TAE-GROUNDED · HYPOTHETICAL ONLY</p><h2>AI technical simulation</h2><p>Enter your own proposed levels; TAE supplies current market context and deterministic risk calculations. No orders are routed.</p></div></div>
              <form className="simulator-form" onSubmit={(event) => void simulateTrade(event)}>
                <label>Instrument<select value={simulationSymbol} onChange={(event) => setSimulationSymbol(event.target.value)}>
                  <option value="BTCUSD">BTC/USD</option><option value="ETHUSD">ETH/USD</option>
                  <option value="XAUUSD">XAU/USD</option><option value="XAGUSD">XAG/USD</option>
                  <option value="EURUSD">EUR/USD</option><option value="GBPUSD">GBP/USD</option>
                  <option value="US500">US 500</option><option value="WTI">WTI Crude</option><option value="AAPL">AAPL</option>
                </select></label>
                <label>Direction<select value={direction} onChange={(event) => setDirection(event.target.value as 'long' | 'short')}><option value="long">Long</option><option value="short">Short</option></select></label>
                <label>Entry price<input type="number" min="0.00000001" step="any" value={simulationEntry} onChange={(event) => setSimulationEntry(event.target.value)} required /></label>
                <label>Stop-loss price<input type="number" min="0.00000001" step="any" value={simulationStop} onChange={(event) => setSimulationStop(event.target.value)} required /></label>
                <label>Take-profit price <span className="optional-field">(optional)</span><input type="number" min="0.00000001" step="any" value={simulationTarget} onChange={(event) => setSimulationTarget(event.target.value)} /></label>
                <label>Account balance (USD)<input type="number" min="1" step="any" value={riskBalance} onChange={(event) => setRiskBalance(event.target.value)} required /></label>
                <label>Risk per trade (%)<input type="number" min="0.1" max="5" step="0.1" value={riskPercent} onChange={(event) => setRiskPercent(event.target.value)} required /><small>Hard-capped by the API.</small></label>
                <label>Win-rate scenario assumption (%)<input type="number" min="0" max="100" step="1" value={winRate} onChange={(event) => setWinRate(event.target.value)} required /><small>Your scenario assumption only; not a forecast or TAE confidence.</small></label>
                <label>Timeframe<select value={timeframe} onChange={(event) => setTimeframe(event.target.value)}>{TIMEFRAMES.map((tf) => <option key={tf}>{tf}</option>)}</select></label>
                <div className="simulation-assumption">Prices are supplied by you and are not inferred from chart candles. Market context and analysis use fresh provider data returned by the TAE service.</div>
                <button className="primary-button compact full-width" type="submit" disabled={busy}>{busy ? <span className="spinner" /> : <Gauge size={16} />} Run TAE technical simulation <ArrowRight size={15} /></button>
              </form>
              {!!simulationStages.length && <ol className="simulation-progress" aria-label="Simulation progress" aria-live="polite">
                {simulationStages.map((stage) => <li className={`simulation-stage ${stage.status}`} key={stage.id}>
                  <span>{stage.status === 'complete' ? <Check size={12} /> : stage.status === 'running' ? <span className="spinner" /> : null}</span>
                  {stage.label}
                </li>)}
              </ol>}
              {actionError && <div className="chart-error" role="alert">{actionError}</div>}
            </section>
            <section className="panel simulation-result">
              <div className="panel-heading"><div><p className="panel-kicker"><ShieldCheck size={14} /> RISK FIRST</p><h2>Scenario report</h2></div></div>
              {!simulation ? <div className="empty-state"><Gauge size={25} /><strong>No simulation run yet</strong><span>Enter explicit trade levels and run TAE to see market context and risk details.</span></div> : <>
                <div className="simulation-provenance">
                  <strong>{simulation.market_data.source}</strong>
                  <span>{new Date(simulation.market_data.as_of * 1000).toISOString().replace('T', ' ').replace('Z', ' UTC')} · {simulation.market_data.candle_count} candles</span>
                  <small>Snapshot {simulation.market_data.snapshot_sha256.slice(0, 16)}…</small>
                </div>
                <div className="simulation-metrics">
                  <div><span>Position size</span><strong>{typeof simulation.simulator.calc.units === 'number' ? simulation.simulator.calc.units.toLocaleString(undefined, { maximumFractionDigits: 6 }) : '—'} {simulation.simulator.calc.position_unit ?? ''}</strong></div>
                  <div><span>Estimated stop loss</span><strong>{typeof simulation.simulator.calc.loss_at_stop === 'number' ? formatPrice(simulation.simulator.calc.loss_at_stop) : '—'} {String(simulation.simulator.calc.account_currency ?? '')}</strong></div>
                  <div><span>Risk of balance</span><strong>{typeof simulation.simulator.calc.risk_pct === 'number' ? `${simulation.simulator.calc.risk_pct.toFixed(2)}%` : '—'}</strong></div>
                  <div><span>Net reward / risk</span><strong>{typeof simulation.simulator.calc.rr_net === 'number' ? `${simulation.simulator.calc.rr_net.toFixed(2)}:1` : 'Not calculated'}</strong></div>
                </div>
                {!!simulation.simulator.analysis.length && <section className="simulation-report-copy"><h3>TAE technical context</h3>{simulation.simulator.analysis.map((line, index) => <p key={index}>{line}</p>)}</section>}
                {!!simulation.simulator.plain_english.length && <section className="simulation-report-copy"><h3>Risk calculation</h3>{simulation.simulator.plain_english.map((line, index) => <p key={index}>{line}</p>)}</section>}
                <details className="simulation-details"><summary>Full TAE market analysis and evidence</summary><pre className="result-json">{readableResult(simulation.market_analysis)}</pre></details>
                <details className="simulation-details"><summary>Calculation details and assumptions</summary><pre className="result-json">{readableResult(simulation.simulator.calc)}</pre><ul>{simulation.assumptions.map((assumption) => <li key={assumption}>{assumption}</li>)}</ul></details>
                <p className="simulation-disclaimer">{simulation.simulator.disclaimer}</p>
              </>}
              <div className="disclaimer"><ShieldCheck size={15} /> Educational calculations only. No live trading is available here.</div>
            </section>
          </div>
        )}

        {activeTab === 'tutor' && (
          <div className="tutor-layout">
            <section className="panel tutor-panel">
              <div className="tutor-header"><span className="feature-icon"><Sparkles size={20} /></span><div><p className="panel-kicker">ZEN TRADE TUTOR</p><h2>Learn the market language</h2><span>Answers may use a configured language model; core trade facts remain deterministic.</span></div></div>
              <form className="tutor-form" onSubmit={(event) => void askTutor(event)}>
                <label htmlFor="tutor-question">Ask an educational question</label>
                <textarea id="tutor-question" value={tutorQuestion} onChange={(event) => setTutorQuestion(event.target.value)} placeholder={`Ask about ${currentMarket.label}, risk, or a trading concept…`} maxLength={300} rows={3} required />
                <div className="tutor-submit"><small>{tutorQuestion.length}/300 characters</small><button className="primary-button compact" type="submit" disabled={busy || !tutorQuestion.trim()}>{busy ? <span className="spinner" /> : <Send size={15} />} Ask tutor</button></div>
              </form>
              {tutorAnswer && <article className="tutor-answer"><div><Sparkles size={16} /><strong>Tutor response</strong></div><pre>{tutorAnswer}</pre><small>This is educational information, not financial advice.</small></article>}
              {actionError && <div className="chart-error" role="alert">{actionError}</div>}
            </section>
            <aside className="panel tutor-safety"><ShieldCheck size={21} /><h3>Grounded by design</h3><p>The tutor explains market concepts and known structured facts. It does not place trades or promise results.</p><span>Selected market: {currentMarket.label} · {timeframe}</span></aside>
          </div>
        )}

        {activePage === 'screener' && (
          <ScreenerPage quotes={quotes} onOpenChart={(nextSymbol) => { setSymbol(nextSymbol); navigateToPage('chart'); }} onOpenAi={() => navigateToPage('ai-analysis')} />
        )}

        {activePage === 'portfolio' && (
          <section className="portfolio-page">
            <header className="portfolio-page-heading">
              <span className="portfolio-title-icon"><PieChart size={28} fill="currentColor" /></span>
              <div><h2>Portfolio</h2><p>Portfolio data is not connected.</p></div>
            </header>
            <div className="portfolio-demo-banner"><span className="demo-pill">UNAVAILABLE</span><span>The backend does not currently provide account balances, holdings, or portfolio history. No sample values are shown.</span></div>
          </section>
        )}

        {activeTab === 'watchlist' && activePage === 'watchlist' && (
          <section className="watchlist-page">
            <header className="watchlist-page-heading">
              <span className="watchlist-title-icon"><Star size={23} fill="currentColor" /></span>
              <div className="watchlist-page-title"><h2>My Watchlist</h2><p>Track your favorite assets and never miss an opportunity.</p></div>
              <div className="watchlist-page-actions">
                <button className="watchlist-add-button" type="button" disabled={busy || isWatched} onClick={() => void addToWatchlist()}><Plus size={15} /> Add Asset</button>
                <button className="watchlist-toolbar-button" type="button" title="Manage watchlists">{activeList?.name ?? 'Manage List'} <ChevronDown size={14} /></button>
                <button className="watchlist-toolbar-button" type="button" onClick={exportWatchlist}><Download size={15} /> Export</button>
              </div>
            </header>
            {(watchlistError || actionError) && <div className="chart-error" role="alert">{watchlistError || actionError}</div>}
            <div className="watchlist-stat-grid">
              <div className="watchlist-stat-card"><span className="watchlist-stat-icon"><BarChart3 size={18} /></span><div><small>Total Assets</small><strong>{savedWatchlistItems.length}</strong></div></div>
              <div className="watchlist-stat-card"><span className="watchlist-stat-icon"><Coins size={18} /></span><div><small>Total Value</small><strong>—</strong><em>Holdings data unavailable</em></div></div>
              <div className="watchlist-stat-card"><span className="watchlist-stat-icon"><TrendingUp size={18} /></span><div><small>Selected Asset · 1h</small><strong className={barChange === null ? '' : barChange >= 0 ? 'positive' : 'negative'}>{barChange === null ? '—' : `${barChange >= 0 ? '+' : ''}${barChange.toFixed(2)}%`}</strong></div></div>
              <div className="watchlist-stat-card"><span className="watchlist-stat-icon"><Coins size={18} /></span><div><small>Today's P/L</small><strong>—</strong><em>Portfolio data unavailable</em></div></div>
              <div className="watchlist-spark-card">{quotes.find((quote) => quote.symbol === symbol) ? <MiniSparkline values={quotes.find((quote) => quote.symbol === symbol)!.sparkline} positive={quotes.find((quote) => quote.symbol === symbol)!.change >= 0} /> : <span>Price history unavailable</span>}</div>
            </div>
            <div className="watchlist-table-panel">
              <div className="watchlist-table-scroll">
                <table className="watchlist-market-table">
                  <thead><tr><th>Symbol</th><th>Name</th><th>Last Price</th><th>1h Change</th><th>24h High</th><th>24h Low</th><th>Volume</th><th>Market Cap</th><th>Action</th></tr></thead>
                  <tbody>
                    {savedWatchlistItems.map((item) => {
                      const market = marketFor(item.symbol);
                      const quote = quotes.find((current) => current.symbol === item.symbol.replace('/', '').toUpperCase());
                      return <tr key={item.id}>
                        <td><button className="watchlist-market-symbol" type="button" onClick={() => { setSymbol(item.symbol.replace('/', '').toUpperCase()); setTimeframe(item.timeframe); navigateToPage('chart'); }}><span className={`mini-market-icon ${market.symbol === 'BTCUSD' ? 'btc' : market.symbol === 'XAUUSD' ? 'gold' : ''}`}>{market.icon}</span><strong>{market.label}</strong></button></td>
                        <td>{market.name}</td>
                        <td className="watchlist-price-cell">{quote ? formatPrice(quote.price) : '—'}</td>
                        <td className={quote ? quote.change >= 0 ? 'positive' : 'negative' : ''}>{quote ? `${quote.change >= 0 ? '+' : ''}${quote.change.toFixed(2)}%` : '—'}</td>
                        <td>{quote?.high24h === null || !quote ? '—' : formatPrice(quote.high24h)}</td>
                        <td>{quote?.low24h === null || !quote ? '—' : formatPrice(quote.low24h)}</td>
                        <td>{quote?.volume24h === null || !quote ? '—' : formatCompact(quote.volume24h)}</td>
                        <td>—</td>
                        <td><button className="watchlist-remove-button" type="button" aria-label={`Remove ${market.label} from watchlist`} title="Remove from watchlist" onClick={() => void removeWatchlistItem(item.listId, item.id)}><Star size={16} fill="currentColor" /></button></td>
                      </tr>;
                    })}
                    {savedWatchlistItems.length === 0 && <tr><td className="watchlist-empty-cell" colSpan={9}>Your demo watchlist is empty. Add an asset to see it here.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="watchlist-lower-grid">
              <section className="watchlist-lower-card">
                <div className="watchlist-lower-heading"><h3><BarChart3 size={15} /> Market Movers</h3><button type="button" onClick={() => navigateToPage('markets')}>See All <ChevronRight size={13} /></button></div>
                <div className="watchlist-mover-tabs">{['Gainers', 'Losers', 'Most Active'].map((tab) => <button type="button" key={tab} className={watchlistMoverTab === tab ? 'active' : ''} onClick={() => setWatchlistMoverTab(tab)}>{tab}</button>)}</div>
                {watchlistMoverTab === 'Most Active'
                  ? <div className="watchlist-empty-bottom">Volume rankings are unavailable from this quote feed.</div>
                  : watchlistMoverQuotes.slice(0, 4).map((quote) => <button className="watchlist-mover-row" key={quote.symbol} type="button" onClick={() => { setSymbol(quote.symbol); navigateToPage('chart'); }}><span><b className="mini-market-icon">{quote.icon}</b>{quote.label}</span><strong>{formatPrice(quote.price)}</strong><span className={quote.change >= 0 ? 'positive' : 'negative'}>{quote.change >= 0 ? '+' : ''}{quote.change.toFixed(2)}%</span></button>)}
              </section>
              <section className="watchlist-lower-card watchlist-events-card">
                <div className="watchlist-lower-heading"><h3><CalendarDays size={15} /> Upcoming Events</h3><button type="button" onClick={() => navigateToPage('economic-calendar')}>See All <ChevronRight size={13} /></button></div>
                {calendarError && <p className="watchlist-event-error">{calendarError}</p>}
                {calendarEvents.slice(0, 4).map((event) => <div className="watchlist-event-row" key={event.id}><time>{new Date(event.eventAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time><strong>{event.event}</strong><span className={`impact-badge impact-${event.impact}`}>{event.impact}</span></div>)}
                {calendarLoading && <div className="watchlist-empty-bottom"><span className="spinner" /> Loading upcoming events…</div>}
                {!calendarLoading && !calendarEvents.length && !calendarError && <div className="watchlist-empty-bottom">No calendar events for this date range.</div>}
              </section>
              <aside className="watchlist-ai-card"><Sparkles size={20} /><span className="assistant-live"><i /> Tutor API</span><h3>ZenTrade AI</h3><p>Ask for educational explanations grounded in available chart data.</p><button type="button" onClick={() => navigateToPage('ai-analysis')}>Ask ZenTrade AI <ArrowRight size={14} /></button></aside>
            </div>
          </section>
        )}

        {activeTab === 'calendar' && activePage === 'economic-calendar' && (
          <section className="panel feature-panel calendar-panel">
            <div className="feature-title"><span className="feature-icon"><CalendarDays size={21} /></span>            <div><p className="panel-kicker">CALENDAR API</p><h2>Economic calendar</h2><p>Calendar events are loaded from the connected backend service and displayed in your browser timezone.</p></div></div>
            <div className="calendar-controls">
              <label>From<input type="date" value={calendarFrom} max={calendarTo} onChange={(event) => setCalendarFrom(event.target.value)} /></label>
              <label>To<input type="date" value={calendarTo} min={calendarFrom} onChange={(event) => setCalendarTo(event.target.value)} /></label>
              <label>Currency<select value={calendarCurrency} onChange={(event) => setCalendarCurrency(event.target.value)}><option value="">All currencies</option>{['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'CHF', 'NZD', 'CNY'].map((value) => <option key={value}>{value}</option>)}</select></label>
              <label>Impact<select value={calendarImpact} onChange={(event) => setCalendarImpact(event.target.value)}><option value="">All impact levels</option><option value="high">High</option><option value="moderate">Moderate</option><option value="low">Low</option><option value="unknown">Unknown</option></select></label>
              <button className="primary-button compact calendar-sync" type="button" disabled={calendarLoading || calendarSyncing} onClick={() => void syncCalendar()}>{calendarSyncing ? <span className="spinner" /> : <RefreshCw size={15} />} Refresh calendar</button>
            </div>
            {calendarError && <div className="chart-error" role="alert">{calendarError}</div>}
            {calendarLoading ? <div className="empty-state"><span className="spinner" /><strong>Loading calendar events…</strong></div> : calendarEvents.length === 0 ? <div className="empty-state"><CalendarDays size={25} /><strong>No events in this range</strong><span>Adjust the date range or filters, or check calendar service availability.</span></div> : (
              <div className="calendar-table-wrap">
                <table className="calendar-table">
                  <thead><tr><th>Time</th><th>Event</th><th>Currency</th><th>Impact</th><th>Actual</th><th>Forecast</th><th>Previous</th></tr></thead>
                  <tbody>{calendarEvents.map((item) => <tr key={item.id}>
                    <td><strong>{new Date(item.eventAt).toLocaleString()}</strong><small>{item.sourceTimeZone ?? 'Timezone unavailable'}</small></td>
                    <td><strong>{item.event}</strong>{item.country && <small>{item.country}</small>}</td>
                    <td>{item.affectedCurrencies.join(', ') || item.currency || '—'}</td>
                    <td><span className={`impact-badge impact-${item.impact}`}>{item.impact}</span></td>
                    <td>{item.actual ?? '—'}</td><td>{item.forecast ?? '—'}</td><td>{item.previous ?? '—'}</td>
                  </tr>)}</tbody>
                </table>
              </div>
            )}
            <div className="disclaimer"><ShieldCheck size={15} /> Economic releases are informational and may be revised by their source.</div>
            <form className="calendar-subscription" onSubmit={(event) => void saveCalendarSubscription(event)}>
              <div><p className="panel-kicker"><Bell size={13} /> CALENDAR NOTIFICATIONS</p><h3>Calendar alerts</h3><p>Notification preferences are saved through the backend. Delivery depends on the configured notification service.</p></div>
              <label className="calendar-checkbox"><input type="checkbox" checked={calendarSubscription.enabled} onChange={(event) => setCalendarSubscription((current) => ({ ...current, enabled: event.target.checked }))} /> Enable notifications</label>
              <label>Minimum impact<select value={calendarSubscription.minimumImpact} onChange={(event) => setCalendarSubscription((current) => ({ ...current, minimumImpact: event.target.value }))}><option value="high">High</option><option value="moderate">Moderate or high</option><option value="low">Any rated impact</option></select></label>
              <label>Currencies<input type="text" maxLength={60} placeholder="All currencies, or e.g. USD, EUR" value={calendarSubscription.currencies.join(', ')} onChange={(event) => setCalendarSubscription((current) => ({ ...current, currencies: event.target.value.split(',').map((value) => value.trim().toUpperCase()).filter(Boolean) }))} /></label>
              <button className="secondary-button compact" type="submit" disabled={calendarSubscriptionSaving}>{calendarSubscriptionSaving ? <span className="spinner" /> : <Check size={15} />} Save alert preference</button>
              {calendarSubscriptionError && <div className="chart-error" role="alert">{calendarSubscriptionError}</div>}
            </form>
          </section>
        )}

        {activePage === 'news' && (
          <NewsPage
            calendarEvents={calendarEvents}
            calendarError={calendarError}
            onOpenCalendar={() => navigateToPage('economic-calendar')}
            onOpenAnalysis={() => navigateToPage('ai-analysis')}
          />
        )}

        {activePage === 'settings' && (
          <section className="page-demo-section">
            <div className="demo-page-intro"><div><span className="demo-kicker">PREFERENCES</span><h2>Settings</h2><p>Visual preference controls are a preview; account security remains available through your secure session.</p></div><span className="demo-pill">Preview</span></div>
            <div className="settings-layout">
              <nav className="settings-nav panel"><button className="selected" type="button"><Settings size={15} /> Preferences</button><button type="button"><Bell size={15} /> Notifications</button><button type="button"><ShieldCheck size={15} /> Security</button></nav>
              <div className="settings-content panel"><div className="analysis-card-heading"><h2>Workspace preferences</h2><span className="demo-pill">Demo controls</span></div>
                <label className="settings-option"><span><strong>Appearance</strong><small>Choose the preferred dashboard appearance.</small></span><select defaultValue="System"><option>System</option><option>Light</option><option>Dark</option></select></label>
                <label className="settings-option"><span><strong>Display currency</strong><small>Used for market value formatting.</small></span><select defaultValue="USD"><option>USD</option><option>EUR</option><option>GBP</option></select></label>
                <div className="settings-option"><span><strong>Account session</strong><small>Sign out from this device securely.</small></span><button className="secondary-button compact" type="button" onClick={() => void signOut()}><LogOut size={14} /> Sign out</button></div>
              </div>
            </div>
          </section>
        )}

        {activeTab === 'notifications' && activePage === 'alerts' && (
          <AlertsPage
            notifications={notificationItems}
            unreadCount={unreadNotifications}
            notificationsError={notificationsError}
            onMarkRead={(id) => void markNotificationRead(id)}
            onMarkAllRead={() => void markAllNotificationsRead()}
            onOpenSettings={() => navigateToPage('economic-calendar')}
            onOpenChart={(nextSymbol) => { setSymbol(nextSymbol); navigateToPage('chart'); }}
            onOpenAi={() => navigateToPage('ai-analysis')}
          />
        )}

        <footer className="app-footer">
          <span>Market values are shown only when returned by configured providers.</span>
          <span>Educational information only · Not financial advice</span>
        </footer>
      </main>

      {recoveryCodes.length > 0 && <RecoveryCodesDialog codes={recoveryCodes} onClose={() => setRecoveryCodes([])} />}
    </div>
  );
}

function WatchlistRows({ lists, onSelect, onRemove }: {
  lists: Watchlist[];
  onSelect: (item: WatchlistItem) => void;
  onRemove: (listId: string, itemId: string) => void;
}) {
  const items = lists.flatMap((list) => list.items.map((item) => ({ ...item, listId: list.id }))).slice(0, 5);
  if (!items.length) return <div className="watchlist-empty">No saved markets yet. Add one from the chart.</div>;
  return <div className="watchlist-rows">{items.map((item) => {
    const market = marketFor(item.symbol);
    return <div className="watchlist-row" key={item.id}>
      <button type="button" className="watchlist-symbol" onClick={() => onSelect(item)}><span className="instrument-icon">{market.icon}</span><span><strong>{market.label}</strong><small>{item.timeframe}</small></span></button>
      <button className="icon-button danger-action" type="button" aria-label={`Remove ${market.label}`} onClick={() => onRemove(item.listId, item.id)}><Trash2 size={15} /></button>
    </div>;
  })}</div>;
}

function Explanation({ result }: { result: ExplainResult }) {
  const events = result.facts?.economic_events ?? [];
  return <article className="explanation-card">
    <div className="explanation-heading"><Sparkles size={17} /><strong>Chart explanation</strong><span>{result.lookahead === false ? 'No lookahead' : 'Engine context'}</span></div>
    <p>{result.ai?.answer || result.text || 'No explanation was returned.'}</p>
    {result.as_of && <small>As of {formatTimestamp(result.as_of)} UTC</small>}
    {result.ai?.status === 'not_configured' && <small>AI narration is not configured; deterministic explanation is shown.</small>}
    {events.length > 0 && <div className="explanation-events"><strong>Economic context used ({events.length})</strong>{events.slice(-5).map((event) => <span key={`${event.event_at}-${event.name}`}>{new Date(event.event_at * 1000).toLocaleString()} · {event.currency ?? event.country ?? 'Macro'} · {event.name}{event.actual ? ` · Actual ${event.actual}` : ''}</span>)}</div>}
  </article>;
}

function CalendarChartContext({ events, onOpenCalendar }: { events: EconomicEvent[]; onOpenCalendar: () => void }) {
  return (
    <div className="chart-event-context">
      <div className="chart-event-heading"><span><CalendarDays size={13} /> ECONOMIC RELEASES IN CHART WINDOW</span><button className="small-link" type="button" onClick={onOpenCalendar}>Open calendar <ArrowRight size={12} /></button></div>
      {events.length === 0 ? <p>No synced economic events overlap this chart window.</p> : events.slice(-4).reverse().map((event) => (
        <div className="chart-event-row" key={event.id}>
          <span className={`event-impact-dot impact-dot-${event.impact}`} />
          <time dateTime={event.eventAt}>{new Date(event.eventAt).toLocaleString()}</time>
          <strong>{event.event}</strong>
          <span>{event.currency ?? (event.affectedCurrencies.join(', ') || event.country || 'Macro')}</span>
          <small>{event.impact} impact{event.actual ? ` · Actual ${event.actual}` : ''}{event.forecast ? ` · Forecast ${event.forecast}` : ''}</small>
        </div>
      ))}
    </div>
  );
}

function AiChatPanel({
  messages,
  question,
  onQuestionChange,
  onSubmit,
  busy,
  apiStatus,
  compact = false,
}: {
  messages: ChatMessage[];
  question: string;
  onQuestionChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  busy: boolean;
  apiStatus: TutorApiStatus;
  compact?: boolean;
}) {
  return <aside className={`analysis-assistant-card ${compact ? 'gold-assistant-card' : ''}`}>
    <div className="assistant-card-heading"><span><Sparkles size={16} /> ZenTrade AI</span><span className={`assistant-live ${apiStatus === 'checking' ? 'checking' : apiStatus === 'unavailable' ? 'offline' : ''}`}><i />{apiStatus === 'checking' ? 'Checking API' : apiStatus === 'available' ? 'API ready' : 'API offline'}</span></div>
    <div className="assistant-messages" aria-live="polite">
      {messages.map((message, index) => message.role === 'user'
        ? <div className="assistant-user-message" key={`user-${index}`}>{message.text}</div>
        : <div className="assistant-answer" key={`assistant-${index}`}><span className="assistant-spark"><Sparkles size={15} /></span><div><p>{message.text}</p>{message.metadata && <small>{message.metadata}</small>}</div></div>)}
      {busy && <div className="assistant-answer assistant-thinking"><span className="assistant-spark"><Sparkles size={15} /></span><p><span className="spinner" /> Thinking…</p></div>}
    </div>
    <form className="assistant-input" onSubmit={onSubmit}>
      <input aria-label="Ask ZenTrade AI" placeholder="Ask a question, or say hello…" value={question} onChange={(event) => onQuestionChange(event.target.value)} maxLength={300} />
      <button type="submit" disabled={busy || !question.trim()} aria-label="Send message">{busy ? <span className="spinner" /> : <Send size={16} />}</button>
    </form>
    <small className="assistant-footnote">AI answers are educational, not financial advice. Chart-specific replies use available provider-backed data.</small>
  </aside>;
}

function PortfolioMiniChart({ tone }: { tone: 'green' }) {
  return <svg className={`portfolio-mini-chart ${tone}`} viewBox="0 0 96 34" aria-hidden="true">
    <path d="M1 27 C12 24 13 29 24 21 S39 23 48 16 S61 19 70 11 S83 14 95 3" />
  </svg>;
}

function StrategyPreviewChart() {
  return <div className="strategy-preview-chart strategy-insight-empty">No equity curve is returned by the strategy API.</div>;
}

function PortfolioDemoChart({ period }: { period: string }) {
  return <div className="portfolio-demo-chart">
    <div className="portfolio-chart-summary"><strong>$12,480.75</strong><span className="positive">+$742.32 (6.32%)</span><small>Illustrative · {period}</small></div>
    <svg viewBox="0 0 760 220" role="img" aria-label={`Illustrative portfolio performance chart for ${period}`}>
      <defs><linearGradient id="portfolio-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#10b981" stopOpacity=".2" /><stop offset="100%" stopColor="#10b981" stopOpacity="0" /></linearGradient></defs>
      {[24, 66, 108, 150, 192].map((y) => <line key={y} x1="44" x2="744" y1={y} y2={y} className="portfolio-chart-gridline" />)}
      <path d="M44 174 C75 166 82 174 111 157 S155 168 183 139 S224 154 257 126 S298 137 329 113 S372 125 403 91 S443 109 473 82 S514 94 544 65 S585 78 615 48 S658 66 684 37 S718 45 744 23 L744 192 L44 192 Z" className="portfolio-chart-area" />
      <path d="M44 174 C75 166 82 174 111 157 S155 168 183 139 S224 154 257 126 S298 137 329 113 S372 125 403 91 S443 109 473 82 S514 94 544 65 S585 78 615 48 S658 66 684 37 S718 45 744 23" className="portfolio-chart-line" />
      <path d="M44 181 C90 176 115 178 156 168 S225 173 269 153 S338 164 379 143 S454 154 493 130 S555 141 594 114 S662 127 703 102 S725 105 744 97" className="portfolio-chart-benchmark" />
      {[['$10k', 196], ['$11k', 154], ['$12k', 112], ['$13k', 70], ['$14k', 28]].map(([label, y]) => <text key={label} x="2" y={Number(y)} className="portfolio-chart-axis">{label}</text>)}
      {['Nov 04', 'Nov 11', 'Nov 18', 'Nov 25', 'Dec 02', 'Dec 09', 'Dec 16'].map((label, index) => <text key={label} x={44 + index * 116} y="216" className="portfolio-chart-axis">{label}</text>)}
    </svg>
    <span className="portfolio-chart-watermark">DEMO PERFORMANCE</span>
  </div>;
}

function StrategyCard({ result }: { result: StrategyResult }) {
  const verdict = result.arbitration?.verdict;
  const stances = [...(result.stances ?? [])].sort((a, b) => b.weight * Math.abs(b.bias) - a.weight * Math.abs(a.bias));
  return <div className="strategy-result">
    <div className="strategy-verdict">
      <span className="panel-kicker">ARBITRATED VIEW · NOT A TRADE SIGNAL</span>
      <strong>{verdict?.call ?? 'No verdict'}</strong>
      <div className="strategy-metrics">
        <span>Conviction <b>{formatRatio(verdict?.conviction)}</b></span>
        <span>Disagreement <b>{formatRatio(verdict?.disagreement)}</b></span>
        <span>Net <b>{typeof verdict?.net === 'number' ? verdict.net.toFixed(2) : '—'}</b></span>
      </div>
      {verdict?.reason && <p>{verdict.reason}</p>}
    </div>
    {!!result.regime?.tags?.length && <div className="regime-tags">{result.regime.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>}
    {!!result.arbitration?.conflicts?.length && <div className="conflicts"><h3>Strategy disagreements</h3>{result.arbitration.conflicts.map((conflict, index) => <p key={index}><b>{conflict.type ? `${conflict.type}: ` : ''}</b>{conflict.explanation ?? conflict.resolution ?? 'Conflicting strategy evidence.'}</p>)}</div>}
    {!!stances.length && <section className="stance-section">
      <div className="stance-heading"><div><h3>Strategy-by-strategy evidence</h3><span>Ranked by current evidence weight · {stances.length} strategies</span></div><small>Current setup is not an order</small></div>
      <div className="stance-list">{stances.map((stance) => {
        const performance = result.performance?.[stance.strategy_id];
        const setup = stance.triggered ? 'Triggered' : stance.setup_on ? 'Setup active' : 'No active setup';
        return <article className="stance-card" key={stance.strategy_id}>
          <div className="stance-title">
            <div><strong>{stance.name}</strong><span>{stance.family} · {stance.horizon}</span></div>
            <b className={`stance-direction ${stance.direction}`}>{stance.direction}</b>
          </div>
          <div className="stance-facts">
            <span>Bias <b>{stance.bias > 0 ? '+' : ''}{stance.bias.toFixed(2)}</b></span>
            <span>Regime fit <b>{formatRatio(stance.regime_fit)}</b></span>
            <span>Evidence weight <b>{stance.weight.toFixed(2)}</b></span>
            <span className={stance.triggered ? 'trigger-active' : ''}>{setup}</span>
          </div>
          {!!stance.rules_met.length && <p className="stance-rule"><b>Observed:</b> {stance.rules_met.slice(0, 2).join('; ')}</p>}
          {performance && <div className="stance-performance">
            <span>Backtest trades <b>{performance.n ?? 0}</b></span>
            <span>Win rate <b>{Math.round((performance.win_rate ?? 0) * 100)}%</b></span>
            <span>Average R <b>{performance.avg_r !== undefined ? `${performance.avg_r > 0 ? '+' : ''}${performance.avg_r.toFixed(2)}R` : '—'}</b></span>
            {performance.low_sample && <em>Low sample; unreliable</em>}
            {performance.edge_significant && <em>Bootstrap 95% CI above zero</em>}
          </div>}
          {!!stance.plan && <p className="stance-rule hypothetical-plan"><b>Hypothetical levels:</b> Entry {formatStrategyPrice(stance.plan.entry_ref)} · Stop {formatStrategyPrice(stance.plan.stop)}{stance.plan.target !== null && stance.plan.target !== undefined ? ` · Target ${formatStrategyPrice(stance.plan.target)}` : ''}</p>}
        </article>;
      })}</div>
      <p className="strategy-history-note">Backtest statistics are calculated from the selected provider chart candles; past results do not predict future outcomes.</p>
    </section>}
    {!!result.excluded?.length && <details className="excluded-strategies"><summary>Strategies not evaluated ({result.excluded.length})</summary>{result.excluded.map((item) => <p key={item.id}><b>{item.id}</b> — {item.reason}</p>)}</details>}
    {!!result.warnings?.length && <div className="warning-list">{result.warnings.map((warning, index) => <p key={index}>{warning}</p>)}</div>}
  </div>;
}

function asksAboutDisplayedChart(question: string, market: Market): boolean {
  const prompt = question.toLowerCase();
  const chartContextTerms = /\b(chart|price|trend|market|support|resistance|current|latest|candle|btc|bitcoin|eth|ethereum|gold|xau|eurusd|gbpusd)\b/i;
  return chartContextTerms.test(prompt)
    || prompt.includes(market.symbol.toLowerCase())
    || prompt.includes(market.name.toLowerCase());
}

function toStrategyCandles(chart: ChartPayload) {
  const volumeByTime = new Map(chart.volume.map((item) => [item.time, item.value]));
  return chart.candles.map((candle) => ({
    t: candle.time,
    o: candle.open,
    h: candle.high,
    l: candle.low,
    c: candle.close,
    v: volumeByTime.get(candle.time) ?? 0,
  }));
}

function isStrategyRule(value: unknown): value is StrategyRule {
  return typeof value === 'object'
    && value !== null
    && 'name' in value && typeof value.name === 'string'
    && 'text' in value && typeof value.text === 'string'
    && 'kind' in value && (value.kind === 'context' || value.kind === 'trigger')
    && 'required' in value && typeof value.required === 'boolean';
}

function isSimulationResult(value: unknown): value is SimulationResult {
  if (!value || typeof value !== 'object'
    || !('simulator' in value) || !value.simulator || typeof value.simulator !== 'object'
    || !('market_analysis' in value) || !value.market_analysis || typeof value.market_analysis !== 'object'
    || !('market_data' in value) || !value.market_data || typeof value.market_data !== 'object') {
    return false;
  }
  const simulator = value.simulator;
  const marketData = value.market_data;
  return 'calc' in simulator && !!simulator.calc && typeof simulator.calc === 'object'
    && 'analysis' in simulator && Array.isArray(simulator.analysis)
    && 'plain_english' in simulator && Array.isArray(simulator.plain_english)
    && 'source' in marketData && typeof marketData.source === 'string'
    && 'as_of' in marketData && typeof marketData.as_of === 'number';
}

function isStrategyTemplate(value: unknown): value is StrategyTemplate {
  return typeof value === 'object'
    && value !== null
    && 'id' in value && typeof value.id === 'string'
    && 'name' in value && typeof value.name === 'string'
    && 'family' in value && typeof value.family === 'string'
    && 'philosophy' in value && typeof value.philosophy === 'string'
    && 'horizon' in value && typeof value.horizon === 'string'
    && 'description' in value && typeof value.description === 'string'
    && 'long_rules' in value && Array.isArray(value.long_rules) && value.long_rules.every(isStrategyRule)
    && 'short_rules' in value && Array.isArray(value.short_rules) && value.short_rules.every(isStrategyRule)
    && 'exit' in value && typeof value.exit === 'string'
    && 'good_regimes' in value && Array.isArray(value.good_regimes) && value.good_regimes.every((item) => typeof item === 'string')
    && 'avoid_regimes' in value && Array.isArray(value.avoid_regimes) && value.avoid_regimes.every((item) => typeof item === 'string')
    && 'timeframes' in value && typeof value.timeframes === 'string'
    && 'directional' in value && typeof value.directional === 'boolean'
    && 'requires_pair' in value && typeof value.requires_pair === 'boolean';
}

function buildStrategyReviewFacts(
  result: StrategyResult,
  symbol: string,
  timeframe: string,
  source: 'api',
) {
  return {
    context_type: 'strategy_engine_review',
    source: 'Strategy engine results calculated from market API candles.',
    question: 'Explain this full strategy-engine run for a learner. Compare strategy agreement and disagreement, summarize current setup states and available backtest metrics, and mention exclusions, low samples, warnings, and data limitations. Do not infer strategy rule definitions that are not supplied. Separate current setup state from historical simulation. Do not predict prices or recommend trades.',
    instrument: { symbol, timeframe, data_source: 'market API', bars: result.n, last_close: result.last_close },
    strategy_outputs_count: (result.stances?.length ?? 0) + (result.excluded?.length ?? 0),
    strategy_source_code_shared: false,
    engine_results: {
      regime: result.regime,
      arbitration: result.arbitration,
      strategies: (result.stances ?? []).map((stance) => ({
        strategy_id: stance.strategy_id,
        name: stance.name,
        family: stance.family,
        group: stance.group,
        horizon: stance.horizon,
        direction: stance.direction,
        bias: stance.bias,
        setup_on: stance.setup_on,
        triggered: stance.triggered,
        regime_fit: stance.regime_fit,
        edge_weight: stance.edge_weight,
        weight: stance.weight,
        evidence_counts: { met: stance.rules_met.length, unmet: stance.rules_unmet.length },
        performance: result.performance?.[stance.strategy_id] ?? null,
      })),
      excluded: result.excluded?.map((item) => ({ id: item.id })),
      warnings: result.warnings,
    },
  };
}

function buildChartFacts(chart: ChartPayload, market: Market, timeframe: string, question: string, source: 'api' | 'demo') {
  const last = chart.candles.at(-1);
  const previous = chart.candles.at(-2);
  return {
    context_type: source === 'api' ? 'market_chart' : 'synthetic_demo_chart',
    source: source === 'api'
      ? `Market API data from ${String(chart.provenance.source ?? chart.provenance.provider ?? 'configured provider')}.`
      : 'Locally generated demo data; not a live market feed.',
    question,
    symbol: market.symbol,
    market_name: market.name,
    timeframe,
    as_of: chart.provenance.as_of ?? chart.provenance.as_of_utc ?? chart.provenance.fetched_at ?? chart.provenance.fetchedAt,
    trend: chart.summary.trend,
    latest_candle: last ? {
      timestamp_utc: new Date(last.time * 1000).toISOString(),
      open: last.open,
      high: last.high,
      low: last.low,
      close: last.close,
    } : null,
    previous_candle_change_percent: last && previous && previous.close
      ? Number((((last.close - previous.close) / previous.close) * 100).toFixed(4))
      : null,
    atr: chart.summary.atr,
  };
}

function formatStrategyPrice(value?: number | null): string {
  return typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: 6 }) : '—';
}

function RecoveryCodesDialog({ codes, onClose }: { codes: string[]; onClose: () => void }) {
  return <div className="modal-backdrop" role="presentation">
    <section className="recovery-modal" role="dialog" aria-modal="true" aria-labelledby="recovery-title">
      <span className="feature-icon"><ShieldCheck size={21} /></span>
      <h2 id="recovery-title">Save your recovery codes</h2>
      <p>Each code works once if you lose access to your authenticator. Save them now; they will not be shown again.</p>
      <div className="recovery-codes">{codes.map((code) => <code key={code}>{code}</code>)}</div>
      <button className="primary-button compact full-width" type="button" onClick={onClose}>I’ve saved these codes <Check size={16} /></button>
    </section>
  </div>;
}

function marketFor(symbol: string): Market {
  const found = MARKETS.find((market) => market.symbol === symbol.replace('/', '').toUpperCase());
  if (found) return found;
  return {
    ...MARKETS[0],
    symbol,
    label: symbol,
    name: 'Market',
  };
}

function marketMatchesCategory(symbol: string, category: string): boolean {
  if (category === 'All Markets' || category === 'All' || category === 'All Assets') return true;
  const normalized = symbol.replace('/', '').toUpperCase();
  return MARKETS.find((market) => market.symbol === normalized)?.category === category;
}

function ScreenerPage({ quotes, onOpenChart, onOpenAi }: {
  quotes: Quote[];
  onOpenChart: (symbol: string) => void;
  onOpenAi: () => void;
}) {
  const categories = ['All', 'Forex', 'Crypto', 'Stocks', 'Indices', 'Commodities'];
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [minChange, setMinChange] = useState('');
  const [maxChange, setMaxChange] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [moverTab, setMoverTab] = useState<'Gainers' | 'Losers'>('Gainers');
  const [showDemoFilters, setShowDemoFilters] = useState(false);
  const [filtersApplied, setFiltersApplied] = useState(false);
  const filteredQuotes = quotes.filter((quote) => {
    const categoryMatch = category === 'All' || marketMatchesCategory(quote.symbol, category);
    const queryMatch = `${quote.label} ${quote.name}`.toLowerCase().includes(query.toLowerCase().trim());
    const minChangeMatch = !minChange || quote.change >= Number(minChange);
    const maxChangeMatch = !maxChange || quote.change <= Number(maxChange);
    const minPriceMatch = !minPrice || quote.price >= Number(minPrice);
    const maxPriceMatch = !maxPrice || quote.price <= Number(maxPrice);
    return categoryMatch && queryMatch && minChangeMatch && maxChangeMatch && minPriceMatch && maxPriceMatch;
  });
  const bullishCount = quotes.filter((quote) => quote.change >= 0).length;
  const bearishCount = quotes.filter((quote) => quote.change < 0).length;
  const movers = [...quotes].sort((a, b) => moverTab === 'Gainers' ? b.change - a.change : a.change - b.change).slice(0, 5);

  function resetFilters() {
    setCategory('All');
    setQuery('');
    setMinChange('');
    setMaxChange('');
    setMinPrice('');
    setMaxPrice('');
    setFiltersApplied(false);
  }

  return <section className="screener-page">
    <header className="screener-page-heading">
      <span className="screener-title-icon"><Filter size={24} /></span>
      <div><h2>Market Screener</h2><p>Filter provider-backed market snapshots.</p></div>
      <div className="screener-header-actions"><span className="screener-live-tag"><i /> Market API</span><button type="button" disabled title="Saving screens is not supported by the backend">Save Screener unavailable <Star size={14} /></button><button type="button" onClick={() => { setCategory('Crypto'); setQuery(''); setMinChange(''); setMaxChange(''); }}>Crypto filter <ChevronDown size={14} /></button></div>
    </header>
    <div className="screener-demo-note"><span className="demo-pill">READ ONLY</span> Results use the connected public market snapshot. Missing instruments are omitted.</div>
    <div className="screener-layout">
      <aside className="screener-filter-panel">
        <div className="screener-filter-heading"><strong>Filters</strong></div>
        <div className="screener-filter-section"><h3>Asset Type</h3><div className="screener-category-options">{categories.map((value) => <button type="button" key={value} className={category === value ? 'active' : ''} onClick={() => setCategory(value)}>{value}</button>)}</div></div>
        <div className="screener-filter-section"><div className="screener-section-title"><h3>24-bar Change %</h3><span>API</span></div><div className="screener-range-fields"><label>Min<input type="number" step="0.1" value={minChange} onChange={(event) => setMinChange(event.target.value)} placeholder="Any" /></label><label>Max<input type="number" step="0.1" value={maxChange} onChange={(event) => setMaxChange(event.target.value)} placeholder="Any" /></label></div></div>
        <div className="screener-filter-section"><h3>Price Range · USD</h3><div className="screener-range-fields"><label>Min price<input type="number" min="0" step="any" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} placeholder="Any" /></label><label>Max price<input type="number" min="0" step="any" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} placeholder="Any" /></label></div></div>
        <div className="screener-filter-section screener-unavailable-filters"><span><Activity size={14} /> Technical indicator filters unavailable</span><span><BarChart3 size={14} /> Market capitalization unavailable</span></div>
        <div className="screener-filter-actions"><button type="button" onClick={resetFilters}><RefreshCw size={13} /> Reset Filters</button><button type="button" onClick={() => setFiltersApplied(true)}><Check size={13} /> Apply Filters</button></div>
      </aside>
      <main className="screener-results">
        <div className="screener-stats">
          <article><span><BarChart3 size={17} /></span><strong>{quotes.length}</strong><small>API instruments</small></article>
          <article><span className="screener-stat-up"><TrendingUp size={17} /></span><strong>{bullishCount}</strong><small>Positive · 1h</small></article>
          <article><span className="screener-stat-down"><TrendingUp size={17} /></span><strong>{bearishCount}</strong><small>Negative · 1h</small></article>
          <article><span><Activity size={17} /></span><strong>—</strong><small>Volume unavailable</small></article>
        </div>
        <div className="screener-table-panel">
          <div className="screener-table-toolbar"><label><Search size={15} /><input placeholder="Search instruments" value={query} onChange={(event) => setQuery(event.target.value)} /></label><span>{filtersApplied ? 'Filters applied' : 'Market API snapshot'}</span><b>{filteredQuotes.length} results</b></div>
          <div className="screener-table-scroll"><table className="screener-table"><thead><tr><th>Symbol</th><th>Name</th><th>Price</th><th>1h Change</th><th>24-bar Volume</th><th>Market Cap</th><th>Trend</th><th>Chart</th></tr></thead><tbody>
            {filteredQuotes.map((quote) => <tr key={quote.symbol}><td><button className="screener-symbol-cell" type="button" onClick={() => onOpenChart(quote.symbol)}><b className="mini-market-icon">{quote.icon}</b>{quote.label}</button></td><td>{quote.name}</td><td className="screener-price">{formatPrice(quote.price)}</td><td className={quote.change >= 0 ? 'positive' : 'negative'}>{quote.change >= 0 ? '+' : ''}{quote.change.toFixed(2)}%</td><td>{quote.volume24h === null ? '—' : formatCompact(quote.volume24h)}</td><td>—</td><td><MiniSparkline values={quote.sparkline} positive={quote.change >= 0} /></td><td><button className="screener-chart-action" type="button" aria-label={`Open ${quote.label} chart`} onClick={() => onOpenChart(quote.symbol)}><ArrowUpRight size={14} /></button></td></tr>)}
            {!filteredQuotes.length && <tr><td className="screener-empty-cell" colSpan={8}>No provider-backed instruments match these filters or market data is unavailable.</td></tr>}
          </tbody></table></div>
          <div className="screener-table-foot">Changes are derived from the loaded provider candle window; they are not trading signals.</div>
        </div>
      </main>
      <aside className="screener-side-column">
        <section className="screener-insights-card"><div className="screener-insights-heading"><span><Sparkles size={16} /> Market Insights</span><span className="demo-pill">Unavailable</span></div><p>No market-wide sentiment or insight endpoint is connected.</p></section>
        <section className="screener-movers-card"><div className="screener-movers-tabs">{(['Gainers', 'Losers'] as const).map((tab) => <button type="button" key={tab} className={moverTab === tab ? 'active' : ''} onClick={() => setMoverTab(tab)}>{tab}</button>)}</div>{movers.map((quote) => <button type="button" className="screener-mover-row" key={quote.symbol} onClick={() => onOpenChart(quote.symbol)}><span><b className="mini-market-icon">{quote.icon}</b>{quote.label}</span><strong className={quote.change >= 0 ? 'positive' : 'negative'}>{quote.change >= 0 ? '+' : ''}{quote.change.toFixed(2)}%</strong></button>)}</section>
        <section className="screener-ai-card"><Sparkles size={18} /><h3>Ask the AI tutor</h3><p>Get educational answers from the configured tutor service.</p><button type="button" onClick={onOpenAi}>Open AI tutor <ArrowRight size={14} /></button></section>
      </aside>
    </div>
  </section>;
}

const DEMO_NEWS_ARTICLES = [
  { id: 'gold', category: 'Commodities', impact: 'High', title: 'Gold prices test resistance as markets weigh rate expectations', summary: 'Illustrative copy for the news layout. This is not a current market report.', image: '/images/news/gold-bars.jpg', alt: 'Gold bullion bars', credit: 'digitalmoneyworld · CC BY 2.0', source: 'https://www.flickr.com/photos/23195413@N07/2438119267', age: 'Demo feature' },
  { id: 'fed', category: 'Economy', impact: 'High', title: 'Policy outlook preview: what traders may watch next', summary: 'Sample story tile to demonstrate image and impact styling.', image: '/images/news/federal-reserve.jpg', alt: 'Federal Reserve Building in Washington, D.C.', credit: 'Boston Public Library · CC BY 2.0', source: 'https://www.flickr.com/photos/24029425@N06/8163999595', age: 'Demo preview' },
  { id: 'bitcoin', category: 'Crypto', impact: 'Medium', title: 'Bitcoin market context and institutional demand', summary: 'Sample headline only. No live news source is connected.', image: '/images/news/bitcoin-coin.jpg', alt: 'Physical Bitcoin coin', credit: 'btckeychain · CC BY 2.0', source: 'https://www.flickr.com/photos/100239928@N08/15659728207', age: 'Demo preview' },
  { id: 'oil', category: 'Commodities', impact: 'Medium', title: 'Oil supply and energy markets: sample briefing', summary: 'Illustrative copy shown until a verified headline feed is configured.', image: '/images/news/pumpjack.jpg', alt: 'Oil pumpjack in Kansas', credit: 'Tony Webster · CC BY 2.0', source: 'https://www.flickr.com/photos/87296837@N00/54558886845', age: 'Demo preview' },
  { id: 'forex', category: 'Forex', impact: 'Low', title: 'Currency markets watch the next economic releases', summary: 'Sample story tile for the Forex category.', image: '/images/news/federal-reserve.jpg', alt: 'Federal Reserve Building in Washington, D.C.', credit: 'Boston Public Library · CC BY 2.0', source: 'https://www.flickr.com/photos/24029425@N06/8163999595', age: 'Demo preview' },
  { id: 'stocks', category: 'Stocks', impact: 'Medium', title: 'Equity-market outlook: a sample editorial card', summary: 'No real company news or recommendations are supplied here.', image: '', alt: '', credit: '', source: '', age: 'Demo preview' },
  { id: 'analysis', category: 'Analysis', impact: 'Medium', title: 'Gold outlook: a sample technical analysis preview', summary: 'Illustrative analysis copy; no current forecast or recommendation is provided.', image: '/images/news/gold-bars.jpg', alt: 'Gold bullion bars', credit: 'digitalmoneyworld · CC BY 2.0', source: 'https://www.flickr.com/photos/23195413@N07/2438119267', age: 'Demo analysis' },
];

function NewsPage({ calendarEvents, calendarError, onOpenCalendar, onOpenAnalysis }: {
  calendarEvents: CalendarEvent[];
  calendarError: string;
  onOpenCalendar: () => void;
  onOpenAnalysis: () => void;
}) {
  return <section className="news-page">
    <header className="news-page-heading"><span className="news-title-icon"><Newspaper size={25} /></span><div><h2>Market News</h2><p>News feed is not connected.</p></div></header>
    <div className="news-demo-banner"><span className="demo-pill">UNAVAILABLE</span><span>No verified news provider is configured, so sample headlines are not shown.</span></div>
    <div className="news-dashboard-grid">
      <section className="news-latest-panel">
        <div className="news-section-heading"><h3>Market News</h3></div>
        <div className="news-no-results">A live news feed is not available from the connected backend.</div>
        <button type="button" onClick={onOpenAnalysis}>Open AI tutor <ArrowRight size={14} /></button>
      </section>
      <aside className="news-right-column">
        <section className="news-calendar-panel">
          <div className="news-section-heading"><h3><CalendarDays size={15} /> Economic Calendar</h3><button type="button" onClick={onOpenCalendar}>See all <ArrowRight size={13} /></button></div>
          {calendarEvents.slice(0, 4).map((event) => <div className="news-calendar-row" key={event.id}><time>{new Date(event.eventAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time><strong>{event.event}</strong><span className={`impact-badge impact-${event.impact}`}>{event.impact}</span></div>)}
          {!calendarEvents.length && <div className="news-no-events">{calendarError || 'No calendar events are available for this range.'}</div>}
        </section>
      </aside>
    </div>
  </section>;
}

function LegacyDemoNewsPage({ calendarEvents, calendarError, onOpenCalendar, onOpenAnalysis }: {
  calendarEvents: CalendarEvent[];
  calendarError: string;
  onOpenCalendar: () => void;
  onOpenAnalysis: () => void;
}) {
  const categories = ['All News', 'Forex', 'Crypto', 'Stocks', 'Commodities', 'Economy', 'Analysis'];
  const [category, setCategory] = useState('All News');
  const [search, setSearch] = useState('');
  const [impact, setImpact] = useState('All impacts');
  const [sort, setSort] = useState('Most recent');
  const visibleArticles = DEMO_NEWS_ARTICLES.filter((article) => {
    const categoryMatches = category === 'All News' || article.category === category;
    const searchMatches = `${article.title} ${article.category}`.toLowerCase().includes(search.toLowerCase().trim());
    const impactMatches = impact === 'All impacts' || article.impact === impact;
    return categoryMatches && searchMatches && impactMatches;
  });
  const sortedArticles = sort === 'Highest impact'
    ? [...visibleArticles].sort((a, b) => ['High', 'Medium', 'Low'].indexOf(a.impact) - ['High', 'Medium', 'Low'].indexOf(b.impact))
    : visibleArticles;
  const featured = sortedArticles[0] ?? DEMO_NEWS_ARTICLES[0];
  const sideArticles = sortedArticles.filter((article) => article.id !== featured.id).slice(0, 3);
  const highImpactCount = calendarEvents.filter((event) => event.impact.toLowerCase() === 'high').length;
  const mediumImpactCount = calendarEvents.filter((event) => ['moderate', 'medium'].includes(event.impact.toLowerCase())).length;
  const lowImpactCount = calendarEvents.filter((event) => event.impact.toLowerCase() === 'low').length;

  return <section className="news-page">
    <header className="news-page-heading"><span className="news-title-icon"><Newspaper size={25} /></span><div><h2>Market News</h2><p>Market context, scheduled releases and research previews.</p></div><div className="news-header-actions"><label className="news-search"><Search size={15} /><input placeholder="Search demo stories…" value={search} onChange={(event) => setSearch(event.target.value)} /></label><select value={impact} onChange={(event) => setImpact(event.target.value)} aria-label="Filter by impact"><option>All impacts</option><option>High</option><option>Medium</option><option>Low</option></select><select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort news"><option>Most recent</option><option>Highest impact</option></select></div></header>
    <div className="news-demo-banner"><span className="demo-pill">DEMO STORIES</span><span>Sample headlines and copy are illustrative, not live reporting. Images are reused under the credits shown on each image.</span></div>
    <nav className="news-category-tabs" aria-label="News categories">{categories.map((item) => <button type="button" key={item} className={category === item ? 'active' : ''} onClick={() => setCategory(item)}>{item}</button>)}</nav>
    <div className="news-dashboard-grid">
      <div className="news-main-column">
        <div className="news-feature-grid">
          <article className="news-featured-story">
            {featured.image ? <img src={featured.image} alt={featured.alt} /> : <span className="news-image-placeholder">Image unavailable</span>}
            <div className="news-featured-overlay"><span className="news-demo-chip">{featured.category} · DEMO</span><h3>{featured.title}</h3><p>{featured.summary}</p><small>{featured.age} · Illustrative content</small></div>
            {featured.source && <a className="news-image-credit" href={featured.source} target="_blank" rel="noreferrer">Image: {featured.credit} ↗</a>}
          </article>
          <div className="news-side-stories">{sideArticles.length ? sideArticles.map((article) => <article className="news-side-story" key={article.id}>{article.image ? <img src={article.image} alt={article.alt} /> : <span className="news-image-placeholder">No image</span>}<div><span className="news-demo-chip small">{article.category} · DEMO</span><h3>{article.title}</h3><small>{article.age}</small>{article.source && <a href={article.source} target="_blank" rel="noreferrer">Image credit: {article.credit} ↗</a>}</div></article>) : <div className="news-no-results">No demo stories match these filters.</div>}</div>
        </div>
        <section className="news-latest-panel">
          <div className="news-section-heading"><h3>Latest News <span className="demo-pill">Demo</span></h3><button type="button" onClick={() => setCategory('All News')}>View all <ArrowRight size={13} /></button></div>
          {sortedArticles.slice(0, 4).map((article) => <article className="news-latest-row" key={`latest-${article.id}`}>{article.image ? <img src={article.image} alt={article.alt} /> : <span className="news-image-placeholder">—</span>}<div><span className="news-demo-chip small">{article.category} · DEMO</span><strong>{article.title}</strong><small>{article.summary}</small></div><span className={`news-impact-pill impact-${article.impact.toLowerCase()}`}>{article.impact} · Demo</span>{article.source ? <a href={article.source} target="_blank" rel="noreferrer" aria-label={`Image credit for ${article.title}`}><ArrowUpRight size={15} /></a> : <span className="news-no-image-credit">No photo</span>}</article>)}
          {!visibleArticles.length && <div className="news-no-results">No demo stories match this search.</div>}
        </section>
      </div>
      <aside className="news-right-column">
        <section className="news-impact-panel"><div className="news-section-heading"><h3>Saved Event Impact</h3><span title="Counts use persisted calendar data"><CheckCircle2 size={14} /></span></div><p>From your saved economic calendar</p>
          {[['High impact', highImpactCount, '#ef626b'], ['Moderate impact', mediumImpactCount, '#f4a62a'], ['Low impact', lowImpactCount, '#94a3b8']].map(([label, count, color]) => <div className="news-impact-row" key={String(label)}><span><i style={{ backgroundColor: String(color) }} />{String(label)}</span><strong>{count}</strong><div><i style={{ width: `${calendarEvents.length ? Math.max(8, Number(count) / calendarEvents.length * 100) : 0}%`, backgroundColor: String(color) }} /></div></div>)}
          {!calendarEvents.length && <small className="news-muted-note">{calendarError || 'No saved releases for this date range.'}</small>}
        </section>
        <section className="news-ai-summary"><div><Sparkles size={17} /><strong>ZenTrade AI Summary</strong><span className="demo-pill">Demo</span></div><p>AI news summaries are a preview until a verified news feed is connected. Use the tutor for grounded explanations of trading concepts and available chart data.</p><button type="button" onClick={onOpenAnalysis}>Ask the AI tutor <ArrowRight size={14} /></button></section>
        <section className="news-calendar-panel"><div className="news-section-heading"><h3><CalendarDays size={15} /> Economic Calendar</h3><button type="button" onClick={onOpenCalendar}>See all <ArrowRight size={13} /></button></div>
          {calendarEvents.slice(0, 4).map((event) => <div className="news-calendar-row" key={event.id}><time>{new Date(event.eventAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time><strong>{event.event}</strong><span className={`impact-badge impact-${event.impact}`}>{event.impact}</span></div>)}
          {!calendarEvents.length && <div className="news-no-events">{calendarError || 'No sample events for this range.'}</div>}
        </section>
      </aside>
    </div>
    <div className="news-image-attribution">Image credits and licenses: {DEMO_NEWS_ARTICLES.slice(0, 4).map((article, index) => <span key={article.id}>{index > 0 ? ' · ' : ''}<a href={article.source} target="_blank" rel="noreferrer">{article.credit}</a></span>)}. Headlines are demo copy, not news.</div>
  </section>;
}

function AlertsPage({ notifications, unreadCount, notificationsError, onMarkRead, onMarkAllRead, onOpenSettings, onOpenAi }: {
  notifications: NotificationItem[];
  unreadCount: number;
  notificationsError: string;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenSettings: () => void;
  onOpenAi: () => void;
  onOpenChart: (symbol: string) => void;
}) {
  return <section className="alerts-page">
    <header className="alerts-page-heading"><span className="alerts-title-icon"><Bell size={25} /></span><div><h2>Notifications</h2><p>Notifications delivered by the backend.</p></div><div className="alerts-header-actions"><button type="button" className="alerts-settings-button" onClick={onOpenSettings}><Settings size={14} /> Settings</button><button type="button" className="alerts-create-button" onClick={onOpenAi}><Sparkles size={14} /> AI Tutor</button></div></header>
    <section className="alerts-inbox-panel">
      <div className="alerts-inbox-heading"><div><h3>Notification Inbox</h3><p>{unreadCount} unread</p></div><button type="button" disabled={!unreadCount} onClick={onMarkAllRead}>Mark all read</button></div>
      {notificationsError && <div className="chart-error" role="alert">{notificationsError}</div>}
      {!notifications.length && !notificationsError ? <div className="alerts-inbox-empty"><Bell size={24} /><strong>No notifications</strong><span>The backend has not returned any notifications.</span></div> : notifications.map((item) => <article className={`notification-item ${item.readAt ? 'read' : ''}`} key={item.id}><span className="notification-indicator" /><div><strong>{item.title}</strong><p>{item.body}</p><small>{new Date(item.createdAt).toLocaleString()}</small></div>{!item.readAt && <button className="small-link" type="button" onClick={() => onMarkRead(item.id)}>Mark read</button>}</article>)}
    </section>
  </section>;
}

function LegacyDemoAlertsPage({ notifications, unreadCount, notificationsError, onMarkRead, onMarkAllRead, onOpenSettings, onOpenChart, onOpenAi }: {
  notifications: NotificationItem[];
  unreadCount: number;
  notificationsError: string;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenSettings: () => void;
  onOpenChart: (symbol: string) => void;
  onOpenAi: () => void;
}) {
  const [pageView, setPageView] = useState<'rules' | 'inbox'>('rules');
  const [activeCategory, setActiveCategory] = useState('All Alerts');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [assetFilter, setAssetFilter] = useState('All Assets');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [alertRules, setAlertRules] = useState<DemoAlert[]>([
    { id: 'demo-1', asset: 'Bitcoin', symbol: 'BTCUSD', kind: 'Price alert', condition: '≥ $100,000.00', active: true, created: 'Dec 4, 2026 · 14:32', triggered: true },
    { id: 'demo-2', asset: 'Gold', symbol: 'XAUUSD', kind: 'Price alert', condition: '≤ $2,600.00', active: true, created: 'Dec 4, 2026 · 11:20' },
    { id: 'demo-3', asset: 'Ethereum', symbol: 'ETHUSD', kind: 'Price alert', condition: '≥ $4,000.00', active: false, created: 'Dec 3, 2026 · 22:15' },
    { id: 'demo-4', asset: 'EUR/USD', symbol: 'EURUSD', kind: 'Price alert', condition: '≤ 1.1550', active: true, created: 'Dec 3, 2026 · 18:45' },
    { id: 'demo-5', asset: 'RSI Indicator', symbol: 'BTCUSD', kind: 'Indicator alert', condition: 'RSI ≤ 30 (1h)', active: true, created: 'Dec 2, 2026 · 16:10' },
    { id: 'demo-6', asset: 'Market Movement', symbol: 'SP500', kind: 'Market alert', condition: 'S&P 500 ≥ 6,800', active: false, created: 'Dec 1, 2026 · 20:20' },
    { id: 'demo-7', asset: 'Bitcoin', symbol: 'BTCUSD', kind: 'Price alert', condition: '≥ $105,000.00', active: true, created: 'Nov 30, 2026 · 13:55' },
    { id: 'demo-8', asset: 'Crude Oil (USOIL)', symbol: 'USOIL', kind: 'Price alert', condition: '≤ $66.00', active: true, created: 'Nov 29, 2026 · 19:30' },
  ]);
  const [newSymbol, setNewSymbol] = useState('BTCUSD');
  const [newKind, setNewKind] = useState<DemoAlert['kind']>('Price alert');
  const [newOperator, setNewOperator] = useState('≥');
  const [newThreshold, setNewThreshold] = useState('');
  const totalActive = alertRules.filter((rule) => rule.active).length;
  const totalPaused = alertRules.length - totalActive;
  const triggeredRule = alertRules.find((rule) => rule.triggered);
  const categoryCounts = {
    'All Alerts': alertRules.length,
    'Price Alerts': alertRules.filter((rule) => rule.kind === 'Price alert').length,
    'Indicator Alerts': alertRules.filter((rule) => rule.kind === 'Indicator alert').length,
    'Market Alerts': alertRules.filter((rule) => rule.kind === 'Market alert').length,
  };
  const filteredRules = alertRules.filter((rule) => {
    const categoryMatch = activeCategory === 'All Alerts' || rule.kind === activeCategory.replace(' Alerts', ' alert').replace('Market alert', 'Market alert');
    const statusMatch = statusFilter === 'All Status' || (statusFilter === 'Active' && rule.active) || (statusFilter === 'Paused' && !rule.active);
    const assetMatch = assetFilter === 'All Assets' || marketMatchesCategory(rule.symbol, assetFilter);
    const searchMatch = `${rule.asset} ${rule.symbol} ${rule.condition} ${rule.kind}`.toLowerCase().includes(search.toLowerCase().trim());
    return categoryMatch && statusMatch && assetMatch && searchMatch;
  });

  function createDemoAlert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const market = marketFor(newSymbol);
    const threshold = newThreshold.trim();
    if (!threshold || !Number.isFinite(Number(threshold))) return;
    const created = new Date().toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const condition = newKind === 'Indicator alert' ? `RSI ${newOperator} ${threshold} (1h)` : `${newOperator} ${formatPrice(Number(threshold))}`;
    setAlertRules((rules) => [{ id: `demo-${Date.now()}`, asset: newKind === 'Indicator alert' ? 'RSI Indicator' : market.name, symbol: market.symbol, kind: newKind, condition, active: true, created }, ...rules]);
    setNewThreshold('');
    setCreateOpen(false);
  }

  return <section className="alerts-page">
    <header className="alerts-page-heading"><span className="alerts-title-icon"><Bell size={25} fill="currentColor" /></span><div><h2>Alerts</h2><p>Preview local demo rules and a sample notification inbox.</p></div><div className="alerts-header-actions"><button type="button" className="alerts-settings-button" onClick={onOpenSettings}><Settings size={14} /> Settings</button><button type="button" className="alerts-create-button" onClick={() => { setPageView('rules'); setCreateOpen((open) => !open); }}><Plus size={15} /> Create Alert</button></div></header>
    <div className="alerts-demo-banner"><span className="demo-pill">DEMO MODE</span><span>Rules, toggles and sample notifications stay in this page. No alert delivery or price-trigger service is connected.</span><button type="button" onClick={() => setPageView('inbox')}>Open demo inbox <ArrowRight size={13} /></button></div>
    <div className="alerts-view-tabs"><button type="button" className={pageView === 'rules' ? 'active' : ''} onClick={() => setPageView('rules')}>Alert Rules <span>{alertRules.length}</span></button><button type="button" className={pageView === 'inbox' ? 'active' : ''} onClick={() => setPageView('inbox')}>Notification Inbox <span>{unreadCount}</span></button></div>
    {pageView === 'inbox' ? <section className="alerts-inbox-panel">
      <div className="alerts-inbox-heading"><div><h3>Demo Notification Inbox</h3><p>Sample notifications are local to this demo; they are not broker price alerts.</p></div><button type="button" disabled={!unreadCount} onClick={onMarkAllRead}>Mark all read</button></div>
      {notificationsError && <div className="chart-error" role="alert">{notificationsError}</div>}
      {!notifications.length && !notificationsError ? <div className="alerts-inbox-empty"><Bell size={24} /><strong>No notifications yet</strong><span>Sample notifications appear here for preview.</span></div> : notifications.map((item) => <article className={`notification-item ${item.readAt ? 'read' : ''}`} key={item.id}><span className="notification-indicator" /><div><strong>{item.title}</strong><p>{item.body}</p><small>{new Date(item.createdAt).toLocaleString()}</small></div>{!item.readAt && <button className="small-link" type="button" onClick={() => onMarkRead(item.id)}>Mark read</button>}</article>)}
    </section> : <div className="alerts-dashboard-grid">
      <main className="alerts-rules-column">
        <nav className="alerts-category-tabs" aria-label="Alert type">{Object.entries(categoryCounts).map(([label, count]) => <button type="button" key={label} className={activeCategory === label ? 'active' : ''} onClick={() => setActiveCategory(label)}>{label}<span>{count}</span></button>)}</nav>
        <div className="alerts-filter-row"><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by status"><option>All Status</option><option>Active</option><option>Paused</option></select><select value={assetFilter} onChange={(event) => setAssetFilter(event.target.value)} aria-label="Filter by asset"><option>All Assets</option><option>Crypto</option><option>Forex</option><option>Commodities</option><option>Stocks</option></select><span className="alerts-date-filter">Last 30 Days <ChevronDown size={13} /></span><label className="alerts-search"><Search size={14} /><input placeholder="Search demo alerts…" value={search} onChange={(event) => setSearch(event.target.value)} /></label></div>
        {createOpen && <form className="alerts-create-form" onSubmit={createDemoAlert}><div><strong>Create demo alert</strong><small>Local preview only; it will not trigger from prices.</small></div><label>Asset<select value={newSymbol} onChange={(event) => setNewSymbol(event.target.value)}>{MARKETS.map((market) => <option value={market.symbol} key={market.symbol}>{market.label}</option>)}</select></label><label>Type<select value={newKind} onChange={(event) => setNewKind(event.target.value as DemoAlert['kind'])}><option>Price alert</option><option>Indicator alert</option><option>Market alert</option></select></label><label>Condition<div className="alerts-condition-input"><select value={newOperator} onChange={(event) => setNewOperator(event.target.value)}><option>≥</option><option>≤</option></select><input type="number" step="any" min="0" required value={newThreshold} onChange={(event) => setNewThreshold(event.target.value)} placeholder="Enter threshold" /></div></label><button type="submit" className="alerts-create-button"><Plus size={13} /> Add demo rule</button></form>}
        <div className="alerts-table-panel"><div className="alerts-table-scroll"><table className="alerts-table"><thead><tr><th>Alert Details</th><th>Condition</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead><tbody>
          {filteredRules.map((rule) => <tr key={rule.id}><td><div className="alert-rule-asset"><span className={`alert-asset-icon ${rule.symbol === 'BTCUSD' ? 'btc' : rule.symbol === 'XAUUSD' ? 'gold' : ''}`}>{marketFor(rule.symbol).icon}</span><span><strong>{rule.asset} {['BTCUSD', 'ETHUSD', 'XAUUSD', 'EURUSD'].includes(rule.symbol) ? `(${marketFor(rule.symbol).label})` : ''}</strong><small>{rule.kind}{rule.triggered ? ' · Demo triggered' : ''}</small></span></div></td><td className="alert-rule-condition">{rule.condition}</td><td><button type="button" className={`alert-toggle ${rule.active ? 'on' : ''}`} aria-pressed={rule.active} onClick={() => setAlertRules((rules) => rules.map((item) => item.id === rule.id ? { ...item, active: !item.active } : item))}><i />{rule.active ? 'On' : 'Off'}</button></td><td>{rule.created}</td><td><button type="button" className="alert-action-button" aria-label={`Edit ${rule.asset} demo alert`} title="Edit demo rule" onClick={() => { setNewSymbol(rule.symbol); setCreateOpen(true); }}><Settings size={14} /></button><button type="button" className="alert-action-button danger" aria-label={`Delete ${rule.asset} demo alert`} title="Delete demo rule" onClick={() => setAlertRules((rules) => rules.filter((item) => item.id !== rule.id))}><Trash2 size={14} /></button></td></tr>)}
          {!filteredRules.length && <tr><td className="alerts-empty-cell" colSpan={5}>No demo rules match these filters.</td></tr>}
        </tbody></table></div><div className="alerts-table-footer">Showing {filteredRules.length} of {alertRules.length} demo rules</div></div>
      </main>
      <aside className="alerts-sidebar">
        <section className="alerts-summary-card"><div className="alerts-side-heading"><h3><BarChart3 size={15} /> Alert Summary</h3><span className="demo-pill">Demo</span></div><div className="alerts-summary-stats"><div><span className="summary-bell"><Bell size={15} /></span><strong>{alertRules.length}</strong><small>Total Rules</small></div><div><span className="summary-check"><CheckCircle2 size={15} /></span><strong>{totalActive}</strong><small>Active</small></div><div><span className="summary-pause">Ⅱ</span><strong>{totalPaused}</strong><small>Paused</small></div><div><span className="summary-trigger"><Activity size={15} /></span><strong>{alertRules.filter((rule) => rule.triggered).length}</strong><small>Triggered · Demo</small></div></div></section>
        <section className="alerts-recent-card"><div className="alerts-side-heading"><h3>Recent Trigger · Demo</h3><span className="demo-pill">Illustrative</span></div>{triggeredRule ? <><div className="alerts-recent-main"><span className="alert-asset-icon btc">₿</span><div><strong>{triggeredRule.asset} ({marketFor(triggeredRule.symbol).label})</strong><small>Sample condition reached · {triggeredRule.condition}</small><small>{triggeredRule.created}</small></div></div><button type="button" onClick={() => onOpenChart(triggeredRule.symbol)}>View Chart <ArrowRight size={13} /></button></> : <p>No demo trigger selected.</p>}</section>
        <section className="alerts-ai-card"><div><Sparkles size={16} /><span>ZenTrade AI</span><span className="demo-pill">Tutor</span></div><h3>Smarter alert ideas</h3><p>Ask the grounded tutor about price levels, chart concepts and risk. It will not create or execute rules.</p><button type="button" onClick={onOpenAi}>Ask AI Assistant <ArrowRight size={13} /></button></section>
      </aside>
    </div>}
  </section>;
}

function MiniSparkline({ values, positive }: { values: number[]; positive: boolean }) {
  if (values.length < 2) return null;
  const low = Math.min(...values);
  const range = Math.max(...values) - low || 1;
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * 52;
    const y = 20 - ((value - low) / range) * 17;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  return <span className={`ticker-sparkline ${positive ? 'up' : 'down'}`} aria-hidden="true"><svg viewBox="0 0 52 22" preserveAspectRatio="none"><polyline points={points} /></svg></span>;
}

function pageTitle(tab: Tab, page: AppPage): string {
  const routeTitles: Partial<Record<AppPage, string>> = {
    overview: 'Overview',
    markets: 'Markets',
    chart: 'Chart',
    'ai-analysis': 'AI Analysis',
    screener: 'Screener',
    'strategy-lab': 'Strategy Lab',
    portfolio: 'Portfolio',
    watchlist: 'Watchlist',
    alerts: 'Alerts',
    news: 'News',
    settings: 'Settings',
    'economic-calendar': 'Economic Calendar',
    'risk-simulator': 'Risk Simulator',
    'ai-tutor': 'AI Tutor',
    'api-lab': 'AI API Lab',
  };
  if (page !== 'ai-analysis') return routeTitles[page] ?? 'ZenTrade';
  return ({
    overview: 'Your trading workspace',
    markets: 'Markets',
    analysis: 'AI Analysis',
    strategies: 'Strategy lab',
    simulator: 'Risk simulator',
    tutor: 'AI tutor',
    watchlist: 'Watchlist',
    calendar: 'Economic calendar',
    notifications: 'Notifications',
    'api-lab': 'AI API Lab',
  })[tab];
}

function pageSubtitle(tab: Tab, page: AppPage): string {
  const routeSubtitles: Partial<Record<AppPage, string>> = {
    overview: 'Your trading workspace for connected market data and analysis tools.',
    markets: 'Explore provider-backed quotes where market data is available.',
    chart: 'Review provider-backed market candles.',
    'ai-analysis': 'Review the selected chart with educational AI context.',
    screener: 'Filter provider-backed market snapshots.',
    'strategy-lab': 'Run registered strategy analysis on the selected chart; no trades are placed.',
    portfolio: 'Portfolio data is unavailable until an account integration is connected.',
    watchlist: 'Keep your selected markets organized in one place.',
    alerts: 'Review notifications returned by the connected backend.',
    news: 'Market news is unavailable until a verified news feed is connected.',
    settings: 'Manage your workspace preferences.',
    'economic-calendar': 'Browse backend economic events and filter by currency or impact.',
    'risk-simulator': 'Test a hypothetical setup with explicit risk assumptions.',
    'ai-tutor': 'Ask about markets and trading concepts in plain language.',
    'api-lab': 'Run safe checks against the authenticated tutor API and inspect each response.',
  };
  if (page !== 'ai-analysis') return routeSubtitles[page] ?? '';
  return ({
    overview: 'A workspace combining connected market data and analysis tools.',
    markets: 'Explore read-only provider market snapshots.',
    analysis: 'Review the selected chart with educational AI context.',
    strategies: 'Run registered strategy analysis on the selected chart; no trades are placed.',
    simulator: 'Test a hypothetical setup with explicit risk assumptions.',
    tutor: 'Ask about markets and trading concepts in plain language.',
    watchlist: 'Keep your selected markets organized in one place.',
    calendar: 'Browse backend economic releases and filter by currency or impact.',
    notifications: 'Review notifications returned by the connected backend.',
    'api-lab': 'Run safe checks against the authenticated tutor API and inspect each response.',
  })[tab];
}

function utcDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function isBullish(trend?: string): boolean {
  return Boolean(trend && /bull|up/i.test(trend));
}

function friendlyTrend(trend: string): string {
  return trend.replace(/[_-]/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatPrice(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const decimals = value >= 1000 ? 2 : value >= 1 ? 4 : 6;
  return new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: decimals }).format(value);
}

function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 2 }).format(value);
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function formatRatio(value?: number): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${(value * 100).toFixed(0)}%` : '—';
}

function formatTimestamp(value?: number): string {
  if (!value) return '—';
  return new Date(value * 1000).toLocaleString();
}

function formatAsOf(provenance?: Record<string, unknown>): string {
  if (!provenance) return 'Timestamp unavailable';
  const timestamp = provenance.as_of ?? provenance.as_of_utc ?? provenance.fetched_at ?? provenance.fetchedAt;
  const source = provenance.source ?? provenance.provider;
  if (typeof timestamp === 'number') return `${source ? `${String(source)} · ` : ''}${formatTimestamp(timestamp)} UTC`;
  if (typeof timestamp === 'string') return `${source ? `${String(source)} · ` : ''}${timestamp}`;
  return source ? `Source: ${String(source)}` : 'Timestamp unavailable';
}

function readableResult(result: unknown): string {
  if (typeof result === 'string') return result;
  if (result && typeof result === 'object') {
    const data = result as Record<string, unknown>;
    for (const key of ['answer', 'text', 'explanation', 'message']) {
      if (typeof data[key] === 'string') return data[key] as string;
    }
  }
  return JSON.stringify(result, null, 2) ?? String(result);
}

function errorText(cause: unknown): string {
  return cause instanceof Error ? cause.message : 'Unexpected API error. Please try again.';
}

function apiFailureText(cause: unknown): string {
  return cause instanceof ApiError
    ? `HTTP ${cause.status}: ${cause.message}`
    : errorText(cause);
}
