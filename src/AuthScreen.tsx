import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { ArrowLeft, ArrowRight, Check, Fingerprint, KeyRound, LockKeyhole, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { post } from './api';

type AuthResponse = {
  accessToken?: string;
  status?: string;
  nextStep?: string;
  setupToken?: string;
  flowToken?: string;
  methods?: string[];
  recoveryCodes?: string[];
};

type Props = {
  onAuthenticated: (accessToken: string, recoveryCodes?: string[]) => void;
  initialScreen?: 'login' | 'register';
  onBackToLanding?: () => void;
};

type Screen = 'login' | 'register' | 'forgot' | 'reset' | 'verify' | 'passkey' | 'totp' | 'mfa';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? '';
const GOOGLE_ID_SCRIPT = 'https://accounts.google.com/gsi/client';
let googleScriptLoad: Promise<void> | null = null;

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: { theme: 'outline'; size: 'large'; shape: 'rectangular'; text: 'continue_with'; width: number },
          ) => void;
        };
      };
    };
  }
}

export default function AuthScreen({ onAuthenticated, initialScreen = 'login', onBackToLanding }: Props) {
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loginWithPassword, setLoginWithPassword] = useState(false);
  const [flowToken, setFlowToken] = useState('');
  const [methods, setMethods] = useState<string[]>([]);
  const [otpAuthUrl, setOtpAuthUrl] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);

  const handleFlowResponse = useCallback(async (result: AuthResponse) => {
    if (result.accessToken) {
      onAuthenticated(result.accessToken, result.recoveryCodes);
      return;
    }
    if (result.status === 'setup_required' && result.setupToken) {
      setFlowToken(result.setupToken);
      if (result.nextStep === 'passkey') {
        setScreen('passkey');
      } else {
        setScreen('totp');
        const totp = await post<{ secret: string; otpauthUrl: string }>(
          '/v1/auth/enroll/totp/start',
          { flowToken: result.setupToken },
          false,
        );
        setTotpSecret(totp.secret);
        setOtpAuthUrl(totp.otpauthUrl);
      }
      return;
    }
    if (result.status === 'second_factor_required' && result.flowToken) {
      setFlowToken(result.flowToken);
      setMethods(result.methods ?? []);
      setScreen('mfa');
      return;
    }
    setNotice('Your request was received. Follow the instructions sent to your email.');
    setScreen('login');
  }, [onAuthenticated]);

  const acceptGoogleCredential = useCallback(async (idToken: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await post<AuthResponse>('/v1/auth/google', { idToken }, false);
      await handleFlowResponse(result);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }, [handleFlowResponse]);

  const reportGoogleError = useCallback((message: string) => setError(message), []);

  useEffect(() => {
    const url = new URL(window.location.href);
    const token = url.searchParams.get('token');
    if (url.pathname === '/verify-email' && token) {
      window.history.replaceState({}, '', '/');
      setScreen('verify');
      setBusy(true);
      void post<AuthResponse>('/v1/auth/verify-email', { token }, false)
        .then(handleFlowResponse)
        .catch((cause: unknown) => setError(errorText(cause)))
        .finally(() => setBusy(false));
    } else if (url.pathname === '/reset-password' && token) {
      window.history.replaceState({}, '', '/');
      setResetToken(token);
      setScreen('reset');
    }
  }, [handleFlowResponse]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (screen === 'login') {
        if (loginWithPassword) {
          const result = await post<AuthResponse>('/v1/auth/login', { email, password }, false);
          await handleFlowResponse(result);
        } else if (!otpSent) {
          const result = await post<{ message?: string }>('/v1/auth/email-otp/send', { email }, false);
          setOtpSent(true);
          setNotice(result.message ?? 'If the address is registered, a sign-in code will be sent.');
        } else {
          const result = await post<AuthResponse>('/v1/auth/email-otp/verify', { email, code: code.trim() }, false);
          await handleFlowResponse(result);
        }
      } else if (screen === 'register') {
        const result = await post<{ message?: string }>('/v1/auth/register', { email }, false);
        setScreen('verify');
        setNotice(result.message ?? 'If the address can be registered, a verification code will be sent.');
      } else if (screen === 'verify') {
        const result = await post<AuthResponse>('/v1/auth/verify-email', { email, code: code.trim() }, false);
        await handleFlowResponse(result);
      } else if (screen === 'forgot') {
        const result = await post<{ message?: string }>('/v1/auth/password/forgot', { email }, false);
        setNotice(result.message ?? 'If password recovery is available, an email will be sent.');
      } else if (screen === 'reset') {
        const result = await post<{ message?: string }>(
          '/v1/auth/password/reset',
          { token: resetToken, password },
          false,
        );
        setNotice(result.message ?? 'Password updated. Sign in again to continue.');
        setScreen('login');
        setLoginWithPassword(true);
      } else if (screen === 'totp') {
        const result = await post<AuthResponse>(
          '/v1/auth/enroll/totp/verify',
          { flowToken, code: code.trim() },
          false,
        );
        if (result.accessToken) onAuthenticated(result.accessToken, result.recoveryCodes);
        else setError('Enrollment could not be completed. Please sign in and try again.');
      } else if (screen === 'mfa') {
        const endpoint = useRecoveryCode ? '/v1/auth/signin/recovery-code' : '/v1/auth/signin/totp';
        const result = await post<AuthResponse>(endpoint, { flowToken, code: code.trim() }, false);
        if (result.accessToken) onAuthenticated(result.accessToken);
      }
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function enrollPasskey() {
    setBusy(true);
    setError('');
    try {
      if (!window.PublicKeyCredential) throw new Error('Passkeys are unavailable in this browser. Use a supported browser on HTTPS or localhost.');
      const { options } = await post<{
        options: Parameters<typeof startRegistration>[0]['optionsJSON'];
      }>('/v1/auth/enroll/passkey/options', { flowToken }, false);
      const response = await startRegistration({ optionsJSON: options });
      const result = await post<AuthResponse>(
        '/v1/auth/enroll/passkey/verify',
        { flowToken, response },
        false,
      );
      if (result.nextStep === 'totp') {
        setScreen('totp');
        const totp = await post<{ secret: string; otpauthUrl: string }>(
          '/v1/auth/enroll/totp/start',
          { flowToken },
          false,
        );
        setTotpSecret(totp.secret);
        setOtpAuthUrl(totp.otpauthUrl);
      } else {
        setError('Passkey setup could not continue. Please sign in again.');
      }
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function signInWithPasskey() {
    setBusy(true);
    setError('');
    try {
      if (!window.PublicKeyCredential) throw new Error('Passkeys are unavailable in this browser. Use a supported browser on HTTPS or localhost.');
      const { options } = await post<{
        options: Parameters<typeof startAuthentication>[0]['optionsJSON'];
      }>('/v1/auth/signin/passkey/options', { flowToken }, false);
      const response = await startAuthentication({ optionsJSON: options });
      const result = await post<AuthResponse>(
        '/v1/auth/signin/passkey/verify',
        { flowToken, response },
        false,
      );
      if (result.accessToken) onAuthenticated(result.accessToken);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  function changeScreen(next: Screen) {
    setError('');
    setNotice('');
    setCode('');
    setOtpSent(false);
    setLoginWithPassword(false);
    setUseRecoveryCode(false);
    setScreen(next);
  }

  async function resendOtp() {
    setBusy(true);
    setError('');
    setNotice('');
    setCode('');
    try {
      const path = screen === 'verify' ? '/v1/auth/resend-verification' : '/v1/auth/email-otp/send';
      const result = await post<{ message?: string }>(path, { email }, false);
      setNotice(result.message ?? 'If the address is eligible, a new code will be sent.');
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  const isPasswordForm = screen === 'forgot' || screen === 'reset';
  const needsPassword = screen === 'reset';
  const needsEmail = screen === 'forgot';
  const title = screen === 'register'
    ? 'Create your account'
    : screen === 'forgot'
      ? 'Reset your password'
      : screen === 'reset'
        ? 'Choose a new password'
        : screen === 'passkey'
          ? 'Secure your account'
          : screen === 'totp'
            ? 'Add an authenticator'
            : screen === 'mfa'
              ? 'Verify it’s you'
              : screen === 'verify'
              ? 'Verify your email'
                : 'Welcome back';

  return (
    <main className="auth-page">
      <section className="auth-promo">
        <div className="brand brand-light"><span className="brand-mark"><i /><i /><i /><i /></span><span>ZenTrade</span></div>
        <div className="promo-copy">
          <div className="eyebrow"><Sparkles size={14} /> INTELLIGENCE FOR EVERY MARKET</div>
          <h1>Trade smarter.<br />Grow <span>steadier.</span></h1>
          <p>Explore sample market layouts, educational risk tools, and an AI-style demo tutor.</p>
        </div>
        <div className="promo-points">
          <div><Check size={15} /> Real market data with source timestamps</div>
          <div><Check size={15} /> Deterministic analysis, explainable AI</div>
          <div><Check size={15} /> Passkeys and multi-factor security</div>
        </div>
        <div className="promo-chart" aria-hidden="true">
          <svg viewBox="0 0 460 190" preserveAspectRatio="none">
            <defs><linearGradient id="promoFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#0ed99c" stopOpacity=".25" /><stop offset="1" stopColor="#0ed99c" stopOpacity="0" /></linearGradient></defs>
            <path d="M0 164 C35 160 36 115 70 132 S104 144 132 104 172 116 198 88 224 112 260 65 298 100 324 58 362 74 387 33 430 43 460 6 V190 H0Z" fill="url(#promoFill)" />
            <path d="M0 164 C35 160 36 115 70 132 S104 144 132 104 172 116 198 88 224 112 260 65 298 100 324 58 362 74 387 33 430 43 460 6" fill="none" stroke="#12d9a0" strokeWidth="2" />
          </svg>
        </div>
        <div className="promo-foot"><ShieldCheck size={15} /> Secure by design <span>•</span> Educational, not financial advice</div>
      </section>

      <section className="auth-panel">
        <div className="brand brand-dark"><span className="brand-mark"><i /><i /><i /><i /></span><span>ZenTrade</span></div>
        <div className="auth-content">
          {onBackToLanding && <button className="back-link" type="button" onClick={onBackToLanding}><ArrowLeft size={15} /> Back to ZenTrade</button>}
          {screen !== 'login' && screen !== 'register' && (screen !== 'verify' || !busy) && (
            <button className="back-link" type="button" onClick={() => changeScreen('login')}><ArrowLeft size={15} /> Back to sign in</button>
          )}
          <div className="auth-heading">
            <div className="auth-icon">
              {screen === 'passkey' ? <Fingerprint /> : screen === 'totp' || screen === 'mfa' ? <LockKeyhole /> : screen === 'verify' ? <Mail /> : <KeyRound />}
            </div>
            <h2>{title}</h2>
            <p>{authSubtitle(screen)}</p>
          </div>

          {screen === 'verify' && busy && <div className="auth-progress"><span className="spinner" /> Confirming your email code…</div>}

          {screen === 'passkey' && (
            <div className="auth-step">
              <div className="secure-note"><Fingerprint size={19} /><span>Your passkey stays on this device. Your biometric data is never shared with ZenTrade.</span></div>
              <button className="primary-button" disabled={busy} onClick={() => void enrollPasskey()} type="button">
                {busy ? <span className="spinner" /> : <Fingerprint size={17} />} Create a passkey <ArrowRight size={16} />
              </button>
              <p className="subtle-copy">Use your device’s fingerprint, face recognition, or screen lock.</p>
            </div>
          )}

          {screen === 'totp' && (
            <form className="auth-step" onSubmit={(event) => void submit(event)}>
              <div className="qr-wrap">{otpAuthUrl && <QRCodeSVG value={otpAuthUrl} size={148} includeMargin />}</div>
              <p className="center-copy">Scan with an authenticator app, then enter its 6-digit code.</p>
              <details className="secret-details">
                <summary>Can’t scan? Enter setup key</summary>
                <code>{totpSecret}</code>
              </details>
              <label className="field-label" htmlFor="totp-code">Authenticator code</label>
              <input id="totp-code" className="auth-input code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} required />
              <button className="primary-button" disabled={busy || code.length !== 6} type="submit">{busy ? <span className="spinner" /> : <Check size={16} />} Verify and finish setup</button>
            </form>
          )}

          {screen === 'mfa' && (
            <div className="auth-step">
              <div className="factor-switch">
                <button className={!useRecoveryCode ? 'selected' : ''} type="button" onClick={() => { setUseRecoveryCode(false); setCode(''); setError(''); }}>Authenticator</button>
                <button className={useRecoveryCode ? 'selected' : ''} type="button" onClick={() => { setUseRecoveryCode(true); setCode(''); setError(''); }}>Recovery code</button>
              </div>
              {!useRecoveryCode && methods.includes('passkey') && (
                <button className="secondary-button passkey-button" type="button" disabled={busy} onClick={() => void signInWithPasskey()}>
                  {busy ? <span className="spinner" /> : <Fingerprint size={17} />} Continue with passkey
                </button>
              )}
              <form onSubmit={(event) => void submit(event)}>
                <label className="field-label" htmlFor="mfa-code">{useRecoveryCode ? 'Single-use recovery code' : '6-digit authenticator code'}</label>
                <input id="mfa-code" className={`auth-input ${useRecoveryCode ? '' : 'code-input'}`} inputMode={useRecoveryCode ? 'text' : 'numeric'} autoComplete={useRecoveryCode ? 'one-time-code' : 'off'} maxLength={useRecoveryCode ? 32 : 6} value={code} onChange={(event) => setCode(useRecoveryCode ? event.target.value : event.target.value.replace(/\D/g, ''))} required />
                <button className="primary-button" disabled={busy || (!useRecoveryCode && code.length !== 6)} type="submit">{busy ? <span className="spinner" /> : <LockKeyhole size={16} />} Verify and sign in</button>
              </form>
            </div>
          )}

          {screen === 'login' && (
            <form className="auth-step" onSubmit={(event) => void submit(event)}>
              <label className="field-label" htmlFor="auth-email">Email address</label>
              <div className="input-wrap"><Mail size={17} /><input id="auth-email" className="auth-input" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></div>
              {loginWithPassword ? (
                <>
                  <label className="field-label" htmlFor="auth-password">Password</label>
                  <div className="input-wrap"><KeyRound size={17} /><input id="auth-password" className="auth-input" type="password" autoComplete="current-password" minLength={10} maxLength={72} value={password} onChange={(event) => setPassword(event.target.value)} required /></div>
                  <button className="text-button forgot-link" type="button" onClick={() => changeScreen('forgot')}>Forgot password?</button>
                </>
              ) : otpSent ? (
                <>
                  <label className="field-label" htmlFor="email-otp-code">Email code</label>
                  <input id="email-otp-code" className="auth-input code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} required />
                  <button className="text-button forgot-link" type="button" disabled={busy} onClick={() => void resendOtp()}>Resend code</button>
                </>
              ) : null}
              <button className="primary-button" disabled={busy || (!loginWithPassword && otpSent && code.length !== 6)} type="submit">
                {busy ? <span className="spinner" /> : loginWithPassword ? <LockKeyhole size={16} /> : otpSent ? <Check size={16} /> : <Mail size={16} />}
                {loginWithPassword ? 'Sign in' : otpSent ? 'Verify code' : 'Send sign-in code'}
                {!busy && <ArrowRight size={16} />}
              </button>
              <button className="text-button auth-method-link" type="button" onClick={() => { setLoginWithPassword(!loginWithPassword); setOtpSent(false); setCode(''); setError(''); setNotice(''); }}>
                {loginWithPassword ? 'Use an email code instead' : 'Use a password instead'}
              </button>
            </form>
          )}

          {screen === 'register' && (
            <form className="auth-step" onSubmit={(event) => void submit(event)}>
              <label className="field-label" htmlFor="auth-email">Email address</label>
              <div className="input-wrap"><Mail size={17} /><input id="auth-email" className="auth-input" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></div>
              <button className="primary-button" disabled={busy} type="submit">
                {busy ? <span className="spinner" /> : <Mail size={16} />} Send verification code {!busy && <ArrowRight size={16} />}
              </button>
            </form>
          )}

          {screen === 'verify' && (
            <form className="auth-step" onSubmit={(event) => void submit(event)}>
              <label className="field-label" htmlFor="verify-email-address">Email address</label>
              <div className="input-wrap"><Mail size={17} /><input id="verify-email-address" className="auth-input" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></div>
              <label className="field-label" htmlFor="verify-email-code">6-digit verification code</label>
              <input id="verify-email-code" className="auth-input code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} required />
              <button className="primary-button" disabled={busy || code.length !== 6} type="submit">
                {busy ? <span className="spinner" /> : <Check size={16} />} Verify email {!busy && <ArrowRight size={16} />}
              </button>
              <button className="text-button auth-method-link" type="button" disabled={busy} onClick={() => void resendOtp()}>Resend code</button>
            </form>
          )}

          {isPasswordForm && (
            <form className="auth-step" onSubmit={(event) => void submit(event)}>
              {needsEmail && (
                <>
                  <label className="field-label" htmlFor="auth-email">Email address</label>
                  <div className="input-wrap"><Mail size={17} /><input id="auth-email" className="auth-input" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></div>
                </>
              )}
              {needsPassword && (
                <>
                  <label className="field-label" htmlFor="auth-password">{screen === 'reset' ? 'New password' : 'Password'}</label>
                  <div className="input-wrap"><KeyRound size={17} /><input id="auth-password" className="auth-input" type="password" autoComplete="new-password" minLength={10} maxLength={72} value={password} onChange={(event) => setPassword(event.target.value)} required /></div>
                  <p className="field-hint">Use at least 10 characters.</p>
                </>
              )}
              <button className="primary-button" disabled={busy} type="submit">
                {busy ? <span className="spinner" /> : screen === 'forgot' ? <Mail size={16} /> : <LockKeyhole size={16} />}
                {screen === 'forgot' ? 'Send reset link' : 'Update password'}
                {!busy && <ArrowRight size={16} />}
              </button>
            </form>
          )}

          {(screen === 'login' || screen === 'register') && GOOGLE_CLIENT_ID && (
            <div className="google-auth-section">
              <div className="auth-divider"><span>OR</span></div>
              <GoogleSignInButton
                clientId={GOOGLE_CLIENT_ID}
                disabled={busy}
                onCredential={acceptGoogleCredential}
                onError={reportGoogleError}
              />
              <p className="google-auth-note">Google ID tokens are verified by ZenTrade. Passkey or authenticator enrollment or verification may still be required.</p>
            </div>
          )}

          {screen === 'login' && (
            <p className="auth-switch">New to ZenTrade? <button className="text-button" type="button" onClick={() => changeScreen('register')}>Create an account</button></p>
          )}
          {screen === 'register' && (
            <p className="auth-switch">Already registered? <button className="text-button" type="button" onClick={() => changeScreen('login')}>Sign in</button></p>
          )}
          {error && <div className="form-message error-message" role="alert">{error}</div>}
          {notice && <div className="form-message success-message" role="status">{notice}</div>}
        </div>
        <div className="auth-footer"><ShieldCheck size={15} /> Your account is protected with passkeys and multi-factor authentication.</div>
      </section>
    </main>
  );
}

function GoogleSignInButton({
  clientId,
  disabled,
  onCredential,
  onError,
}: {
  clientId: string;
  disabled: boolean;
  onCredential: (credential: string) => Promise<void>;
  onError: (message: string) => void;
}) {
  const button = useRef<HTMLDivElement>(null);
  const disabledRef = useRef(disabled);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

  useEffect(() => {
    let active = true;
    loadGoogleIdentity()
      .then(() => {
        if (!active || !button.current || !window.google?.accounts.id) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          auto_select: false,
          cancel_on_tap_outside: true,
          callback: (response) => {
            if (disabledRef.current) return;
            if (!response.credential) {
              onError('Google did not return an identity token. Please try again.');
              return;
            }
            void onCredential(response.credential);
          },
        });
        window.google.accounts.id.renderButton(button.current, {
          theme: 'outline',
          size: 'large',
          shape: 'rectangular',
          text: 'continue_with',
          width: 360,
        });
      })
      .catch((cause: unknown) => {
        if (active) onError(errorText(cause));
      });

    return () => {
      active = false;
      button.current?.replaceChildren();
    };
  }, [clientId, onCredential, onError]);

  return <div className={`google-button-wrap ${disabled ? 'is-disabled' : ''}`} aria-disabled={disabled} ref={button} />;
}

function loadGoogleIdentity(): Promise<void> {
  if (window.google?.accounts.id) return Promise.resolve();
  if (googleScriptLoad) return googleScriptLoad;

  googleScriptLoad = new Promise<void>((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>(`script[src="${GOOGLE_ID_SCRIPT}"]`);
    const onLoad = () => window.google?.accounts.id
      ? resolve()
      : reject(new Error('Google sign-in loaded without its identity service.'));
    const onError = () => reject(new Error('Could not load Google sign-in. Check your connection and content security policy.'));

    if (!script) {
      script = document.createElement('script');
      script.src = GOOGLE_ID_SCRIPT;
      script.async = true;
      script.defer = true;
    }
    if (script.dataset.identityLoaded === 'true') {
      onLoad();
      return;
    }
    script.addEventListener('load', onLoad, { once: true });
    script.addEventListener('error', onError, { once: true });
    script.addEventListener('load', () => { script?.setAttribute('data-identity-loaded', 'true'); }, { once: true });
    if (!script.isConnected) document.head.appendChild(script);
  }).catch((cause: unknown) => {
    googleScriptLoad = null;
    throw cause;
  });

  return googleScriptLoad;
}

function authSubtitle(screen: Screen): string {
  switch (screen) {
    case 'register': return 'We’ll send a one-time email code to verify your account.';
    case 'forgot': return 'We’ll email you a secure, single-use password reset link.';
    case 'reset': return 'Choose a new password to secure your account.';
    case 'verify': return 'Enter the six-digit code we sent to your email to continue secure setup.';
    case 'passkey': return 'Add a passkey as an additional required sign-in factor.';
    case 'totp': return 'Set up an authenticator as a required backup second factor.';
    case 'mfa': return 'Complete your second factor to access your workspace.';
    case 'login': return 'Sign in with an emailed code, then confirm with your passkey or authenticator.';
    default: return 'Sign in to your market intelligence workspace.';
  }
}

function errorText(cause: unknown): string {
  return cause instanceof Error ? cause.message : 'Something went wrong. Please try again.';
}
