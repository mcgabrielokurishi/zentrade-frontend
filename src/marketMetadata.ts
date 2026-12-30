export type MarketCategory = 'Crypto' | 'Forex' | 'Stocks' | 'Indices' | 'Commodities';

export type MarketMetadata = {
  symbol: string;
  label: string;
  name: string;
  icon: string;
  category: MarketCategory;
};

export const MARKET_METADATA: MarketMetadata[] = [
  { symbol: 'BTCUSD', label: 'BTC/USD', name: 'Bitcoin', icon: '₿', category: 'Crypto' },
  { symbol: 'ETHUSD', label: 'ETH/USD', name: 'Ethereum', icon: '◆', category: 'Crypto' },
  { symbol: 'XAUUSD', label: 'XAU/USD', name: 'Gold', icon: 'Au', category: 'Commodities' },
  { symbol: 'EURUSD', label: 'EUR/USD', name: 'Euro / U.S. Dollar', icon: '€', category: 'Forex' },
  { symbol: 'GBPUSD', label: 'GBP/USD', name: 'British Pound / U.S. Dollar', icon: '£', category: 'Forex' },
  { symbol: 'NAS100', label: 'NAS100', name: 'US Tech 100', icon: 'N', category: 'Indices' },
  { symbol: 'AAPL', label: 'AAPL', name: 'Apple Inc.', icon: 'A', category: 'Stocks' },
  { symbol: 'TSLA', label: 'TSLA', name: 'Tesla Inc.', icon: 'T', category: 'Stocks' },
  { symbol: 'NVDA', label: 'NVDA', name: 'NVIDIA Corp.', icon: 'N', category: 'Stocks' },
  { symbol: 'GOOGL', label: 'GOOGL', name: 'Alphabet Inc.', icon: 'G', category: 'Stocks' },
  { symbol: 'MSFT', label: 'MSFT', name: 'Microsoft Corp.', icon: 'M', category: 'Stocks' },
  { symbol: 'SOLUSD', label: 'SOL/USD', name: 'Solana', icon: '◎', category: 'Crypto' },
  { symbol: 'XRPUSD', label: 'XRP/USD', name: 'XRP', icon: 'X', category: 'Crypto' },
  { symbol: 'DOGEUSD', label: 'DOGE/USD', name: 'Dogecoin', icon: 'Ð', category: 'Crypto' },
  { symbol: 'BNBUSD', label: 'BNB/USD', name: 'BNB', icon: '◆', category: 'Crypto' },
];

export const MARKET_TICKER_SYMBOLS = ['BTCUSD', 'ETHUSD', 'XAUUSD', 'EURUSD', 'GBPUSD'];
