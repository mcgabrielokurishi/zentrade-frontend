import { useState } from 'react';
import { Activity, CheckCircle2, CircleAlert, Play, RotateCw } from 'lucide-react';
import { ApiError, post, request } from './api';

type CheckState = 'pending' | 'running' | 'success' | 'failed';
type ApiCheck = {
  id: string;
  title: string;
  method: 'GET' | 'POST';
  path: string;
  state: CheckState;
  elapsedMs?: number;
  output?: unknown;
};

const CHECKS: Omit<ApiCheck, 'state' | 'elapsedMs' | 'output'>[] = [
  { id: 'health', title: 'Tutor service health', method: 'GET', path: '/v1/tutor/healthz' },
  { id: 'ask', title: 'General tutor response', method: 'POST', path: '/v1/tutor/ask' },
  { id: 'chart', title: 'Grounded live-chart explanation', method: 'POST', path: '/v1/chart/explain' },
];

export default function ApiLab() {
  const [results, setResults] = useState<ApiCheck[]>([]);
  const [running, setRunning] = useState(false);

  async function runChecks() {
    setRunning(true);
    setResults(CHECKS.map((check) => ({ ...check, state: 'pending' })));

    for (const check of CHECKS) {
      setResults((current) => current.map((result) => result.id === check.id ? { ...result, state: 'running' } : result));
      const started = performance.now();
      try {
        let output: unknown;
        if (check.id === 'health') {
          output = await request('/v1/tutor/healthz');
        } else if (check.id === 'ask') {
          output = await post('/v1/tutor/ask', { question: 'Hello. Reply with one brief greeting.' });
        } else {
          output = await post('/v1/chart/explain', {
            symbol: 'BTCUSD',
            tf: '1h',
            question: 'Briefly explain the latest available BTC/USD chart context.',
          });
        }
        setResults((current) => current.map((result) => result.id === check.id
          ? { ...result, state: 'success', elapsedMs: Math.round(performance.now() - started), output }
          : result));
      } catch (error) {
        const output = error instanceof ApiError
          ? `HTTP ${error.status}: ${error.message}`
          : error instanceof Error ? error.message : 'Unexpected API error.';
        setResults((current) => current.map((result) => result.id === check.id
          ? { ...result, state: 'failed', elapsedMs: Math.round(performance.now() - started), output }
          : result));
      }
    }

    setRunning(false);
  }

  const failures = results.filter((result) => result.state === 'failed').length;
  const completed = results.length > 0 && results.every((result) => result.state === 'success' || result.state === 'failed');

  return <section className="api-lab-page">
    <header className="api-lab-intro panel">
      <div className="api-lab-heading-icon"><Activity size={21} /></div>
      <div>
        <p className="panel-kicker">SAFE API DIAGNOSTICS</p>
        <h2>AI API Lab</h2>
        <p>Run a small, sequential check of the authenticated tutor health, greeting, and chart-context endpoints.</p>
      </div>
      <button className="primary-button compact" type="button" disabled={running} onClick={() => void runChecks()}>
        {running ? <span className="spinner" /> : results.length ? <RotateCw size={15} /> : <Play size={15} />}
        {running ? 'Checking…' : results.length ? 'Run checks again' : 'Run safe AI checks'}
      </button>
    </header>

    <div className="api-lab-note" role="note">
      These checks only call tutor health and educational explanation routes. The two POST checks may use your configured AI provider. This page does not call trading, account, credential, or provider-mutation routes.
    </div>

    {completed && <div className={`api-lab-summary ${failures ? 'has-failures' : ''}`} role="status">
      {failures ? <CircleAlert size={16} /> : <CheckCircle2 size={16} />}
      {failures ? `${failures} of ${results.length} checks failed. Read the endpoint response below.` : `${results.length} checks passed.`}
    </div>}

    <div className="api-lab-results">
      {results.map((result) => (
        <article className={`api-lab-result ${result.state}`} key={result.id}>
          <div className="api-lab-result-heading">
            <div><h3>{result.title}</h3><code>{result.method} {result.path}</code></div>
            <div className="api-lab-result-status">
              {result.state === 'running' ? <span className="spinner" /> : result.state === 'success' ? <CheckCircle2 size={16} /> : result.state === 'failed' ? <CircleAlert size={16} /> : null}
              <span>{result.state === 'success' || result.state === 'failed' ? `${result.state}${result.elapsedMs !== undefined ? ` · ${result.elapsedMs} ms` : ''}` : result.state}</span>
            </div>
          </div>
          {result.output !== undefined && <pre>{typeof result.output === 'string' ? result.output : JSON.stringify(result.output, null, 2)}</pre>}
        </article>
      ))}
    </div>
  </section>;
}
