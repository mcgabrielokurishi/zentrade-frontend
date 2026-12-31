# ZenTrade frontend

The web client is a React + TypeScript application built with Vite. It uses
TradingView Lightweight Charts and Advanced Charts for candle rendering. The
Advanced Charts runtime assets are bundled in `public/charting_library`, so
the frontend build does not depend on files outside this repository. The
authenticated chart and strategy lab call the NestJS market API; the public
landing page uses its read-only market snapshot endpoint. When live data is
unavailable, the chart falls back to visibly labelled local demo candles.
Watchlists, calendar events, notifications, and risk previews remain demo
features.

## Run locally

1. Copy `.env.example` to `.env.local` and set `VITE_API_BASE_URL` if the API
   gateway is not at `http://localhost:3000`. To show Google sign-in, set
   `VITE_GOOGLE_CLIENT_ID` to the public web OAuth client ID accepted by the
   API's `GOOGLE_OAUTH_CLIENT_IDS` configuration.
2. Install and start the web app:

   ```sh
   npm install
   npm run dev
   ```

3. Configure the API gateway's `CORS_ORIGINS` to include the exact local web
   origin `http://localhost:3001`. For production, set the frontend host's
   `VITE_API_BASE_URL` to `https://api-production-e7de7d7a.up.railway.app` and
   add the exact deployed frontend origin to the API's `CORS_ORIGINS`. Start
   the NestJS gateway, database, quant, and tutor services using the setup in
   `../tae/README.md`.
4. The API's email, WebAuthn, TOTP encryption, and provider credentials must be
   configured independently as described in `../tae/docs/SECURE_AUTHENTICATION.md`
   and `../tae/docs/TRADINGVIEW_AND_AI_CHART.md`.
   The quant service includes public Binance access for supported crypto
   markets. Configure `OANDA_TOKEN` (and optionally `OANDA_ENV`) for supported
   forex and gold symbols. Stock and index data require a configured
   `FMP_API_KEY`, `FINNHUB_API_KEY`, or `TWELVE_DATA_API_KEY` provider. Keep all
   provider credentials in the backend environment, never in the frontend.
5. Add `GROQ_API_KEY` to the backend environment used by the tutor service
   (and optionally set `GROQ_MODEL`, which defaults to `llama-3.3-70b-versatile`).
   Never put this key in a `VITE_*` variable or frontend `.env` file.

The first account must verify its email, register a passkey, and enroll TOTP
before the API issues a session. Google sign-in uses Google's Identity Services
to obtain an ID token, which is verified by the API and enters the same
passkey/MFA flow. Add `http://localhost:3001` (and the production frontend
origin) to the OAuth client's authorized JavaScript origins.

## Security behavior

- Access tokens stay in JavaScript memory only. The client never writes them,
  refresh tokens, MFA flow tokens, or recovery codes to local/session storage.
- Browser refresh tokens are sent and rotated by the API in its HttpOnly,
  SameSite=Strict cookie. Requests include credentials for the configured API
  origin; the API must allow only the exact frontend origin.
- Passkey and TOTP enrollment/sign-in use the existing server-verified flows.
  Recovery codes are displayed only when issued and are not persisted by the UI.
- Live chart and quote responses are read-only and depend on backend provider
  configuration. Any local chart fallback is labelled demo data; strategy
  results also identify when their input candles came from that fallback.
- Strategy analysis calls the backend strategy engine with the selected chart
  candles. It is research output only and does not place or route orders.
- Alerts, calendar entries, risk calculations, portfolio values, and other
  unconnected workspace features remain illustrative and must not be treated as
  current market information or trade recommendations.
- Demo workspace interactions do not place orders or connect a live broker.

For production, serve the built `dist/` directory over HTTPS and configure the
hosting platform with a restrictive Content-Security-Policy, `frame-ancestors`,
`X-Content-Type-Options`, `Referrer-Policy`, and a strict Permissions-Policy.
Allow `connect-src` only for the frontend origin and configured API origin,
plus Google's Identity Services origin when Google sign-in is enabled; allow
Google's Identity Services script and frame origins only when needed. Avoid
wildcard CORS and do not expose provider or server credentials as `VITE_*`
variables. The Google OAuth client ID is public configuration, not a secret.
Confirm market-data redistribution rights before launch.

## Included pages

- The authenticated workspace has direct routes for `/overview`, `/markets`,
  `/chart`, `/ai-analysis`, `/screener`, `/strategy-lab`, `/portfolio`,
  `/watchlist`, `/alerts`, `/news`, `/settings`, and `/api-lab`. The economic
  calendar, risk simulator, and tutor are also available at
  `/economic-calendar`, `/risk-simulator`, and `/ai-tutor`.
- Overview, Markets, Gold chart, and Watchlist pages with a consistent shared
  workspace shell; market charts use the configured API when available
- Authenticator/passkey-backed sign-in and enrollment flows
- API-backed educational tutor responses, chart data, and strategy analysis;
  demo fallbacks, risk calculations, and watchlists are clearly identified
- AI Strategy Review sends computed outputs from the full strategy run to the
  tutor for contextual explanation. Strategy rule definitions are not sent to
  the AI provider; this is per-request grounding, not model fine-tuning or
  persistent training.
- AI API Lab that runs three safe tutor health/response checks sequentially and
  displays each raw response; it does not call every operation in Swagger
- Animated hypothetical trade replay with labelled entry, profit, and risk
  zones; it never places orders
- Demo economic calendar with date, currency, and impact filters
- Local demo alert preferences and sample notification inbox
- Responsive dashboard layout and consistent icon treatment based on the
  supplied ZenTrade screens

News, portfolio, notification-delivery, and broker APIs remain unconnected.
Market charts and strategy analysis require a valid authenticated session and
the NestJS and quant services. The public landing snapshot does not require
authentication. AI requests also require backend Groq configuration.
Authentication remains server-backed. No workspace feature places trades.

The News preview images are sourced from Creative Commons-licensed Flickr
photos: gold bullion by digitalmoneyworld (CC BY 2.0), the Federal Reserve
building by Boston Public Library (CC BY 2.0), a physical Bitcoin by
btckeychain (CC BY 2.0), and an oil pumpjack by Tony Webster (CC BY 2.0).
Attribution links are displayed alongside the images in the UI.
"# zentrade-frontend" 
