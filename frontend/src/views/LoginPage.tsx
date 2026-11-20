import React, { useState, useEffect, useRef } from 'react';
import {
  User,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  Sun,
  Moon,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';
import { PersonnelAccount } from '../types/auth';
import { ForgotPasswordModal } from '../components/auth/ForgotPasswordModal';
import { SolarBackdrop } from '../components/common/SolarBackdrop';
import { useTheme } from '../context/ThemeContext';
import { API_BASE } from '../config/apiConfig';

// The conditional import keeps credential data and shortcut helpers out of production chunks.
const DevelopmentQuickLogin = import.meta.env.DEV
  ? React.lazy(() => import('../dev/QuickLogin.dev'))
  : null;

interface LoginPageProps {
  onLoginSuccess: (user: PersonnelAccount, token: string, rememberMe: boolean) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ username?: string; password?: string }>({});
  const [isForgotOpen, setIsForgotOpen] = useState(false);
  const [engineStatus, setEngineStatus] = useState<'checking' | 'online' | 'offline'>('checking');
  const { theme, toggleTheme } = useTheme();

  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE}/api/health`, { signal: controller.signal })
      .then((res) => setEngineStatus(res.ok ? 'online' : 'offline'))
      .catch(() => {
        if (!controller.signal.aborted) setEngineStatus('offline');
      });
    return () => controller.abort();
  }, []);

  const executeLogin = async (targetUser: string, targetPass: string) => {
    const cleanUser = targetUser.trim();
    const cleanPass = targetPass.trim();

    if (!cleanUser || !cleanPass) {
      const nextFieldErrors: { username?: string; password?: string } = {};
      if (!cleanUser) nextFieldErrors.username = 'Please enter your username.';
      if (!cleanPass) nextFieldErrors.password = 'Please enter your password.';
      setFieldErrors(nextFieldErrors);
      setError('Please enter both your username and password before signing in.');
      if (!cleanUser) usernameRef.current?.focus();
      else passwordRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: cleanUser,
          password: cleanPass,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.error || errorData?.message || 'Invalid credentials or inactive account.');
      }

      const data = await response.json();
      onLoginSuccess(data.user, data.token, rememberMe);
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Login failed. Please verify the backend server is reachable and check your credentials.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeLogin(username, password);
  };

  const currentYear = new Date().getFullYear();

  return (
    <div className="min-h-viewport bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans antialiased selection:bg-dasureco-gold selection:text-slate-900 flex flex-col justify-between relative isolate overflow-x-clip transition-colors">
      {/* Uniform Decorative Solar & Grid Background */}
      <SolarBackdrop />

      {/* Top Bar Theme Toggle */}
      <div className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 flex justify-end">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/85 hover:bg-white dark:bg-slate-900/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700/80 shadow-xs backdrop-blur-md transition-colors text-xs font-medium cursor-pointer"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-400" strokeWidth={2} />
              <span>Light Mode</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-dasureco-teal" strokeWidth={2} />
              <span>Dark Mode</span>
            </>
          )}
        </button>
      </div>

      {/* Main Centered Container */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-4 sm:py-6 sm:px-6 lg:px-8">
        <div className="w-full max-w-5xl bg-white dark:bg-slate-900/95 rounded-3xl shadow-[0_20px_45px_-15px_rgba(0,78,100,0.14)] dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.65)] border border-slate-200/80 dark:border-slate-800/90 backdrop-blur-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12 transition-colors">
          {/* Left Branding Panel (Split-Screen on Desktop, Top Banner on Mobile) */}
          <section className="lg:col-span-5 bg-gradient-to-br from-dasureco-teal via-dasureco-teal-dark to-[#003848] dark:from-[#004E64] dark:via-[#003848] dark:to-[#02202B] text-white p-7 sm:p-9 flex flex-col justify-between relative overflow-hidden dark:border-b lg:dark:border-b-0 lg:dark:border-r dark:border-slate-800/80">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 -left-20 w-64 h-64 rounded-full border-[24px] border-dasureco-emerald/20"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 rounded-full border-[28px] border-dasureco-gold/20"
            />

            {/* Top Badge */}
            <div className="relative z-10 flex items-center justify-between lg:justify-start gap-2">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold tracking-wide uppercase bg-white/10 text-dasureco-gold border border-white/15 backdrop-blur-xs">
                <span className="w-2 h-2 rounded-full bg-dasureco-gold animate-pulse" />
                Clean Energy Initiative
              </span>
            </div>

            {/* Center Logo Showcase */}
            <div className="relative z-10 my-7 lg:my-0 flex flex-col items-center text-center">
              <div className="w-32 h-32 sm:w-40 sm:h-40 rounded-full bg-white dark:bg-slate-100 p-3 shadow-2xl ring-4 ring-dasureco-gold/40 dark:ring-dasureco-gold/30 flex items-center justify-center mb-5 transition-transform duration-300 hover:scale-105">
                <img
                  src="/dasureco-sbu-logo.png"
                  alt="DASURECO Solar Business Unit Official Logo"
                  className="w-full h-full object-contain"
                />
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-snug">
                DASURECO Solar Business Unit
              </h1>
              <p className="mt-2.5 text-sm text-teal-100/90 max-w-xs leading-relaxed">
                Davao del Sur Electric Cooperative, Inc. — Operations &amp; Monitoring Portal
              </p>
            </div>

            {/* Bottom Feature Highlights */}
            <div className="relative z-10 hidden sm:grid grid-cols-2 gap-3 pt-5 border-t border-white/15 text-xs text-teal-100">
              <div className="flex items-start gap-2.5">
                <div className="p-1.5 rounded-lg bg-dasureco-emerald/25 text-dasureco-gold shrink-0">
                  <Sun className="w-4 h-4" strokeWidth={1.85} />
                </div>
                <div>
                  <p className="font-semibold text-white">SBU Operations</p>
                  <p className="text-teal-200/80 text-[11px]">Memos &amp; unit tracking</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="p-1.5 rounded-lg bg-dasureco-emerald/25 text-dasureco-gold shrink-0">
                  <ShieldCheck className="w-4 h-4" strokeWidth={1.85} />
                </div>
                <div>
                  <p className="font-semibold text-white">Authorized Access</p>
                  <p className="text-teal-200/80 text-[11px]">SBU Staff &amp; Engineers</p>
                </div>
              </div>
            </div>
          </section>

          {/* Right Login Form Panel */}
          <section className="lg:col-span-7 p-6 sm:p-9 lg:p-10 flex flex-col justify-center bg-white dark:bg-slate-900/95 transition-colors">
            <div className="w-full max-w-md mx-auto">
              {/* Header */}
              <div className="mb-6">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-dasureco-emerald dark:text-emerald-400 mb-1.5">
                  <span className="w-5 h-0.5 bg-dasureco-emerald dark:bg-emerald-400 rounded-full" />
                  Enterprise Portal
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                  Welcome back
                </h2>
                <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                  Sign in with your DASURECO SBU username to manage solar operations.
                </p>
              </div>

              {/* Status / Error Alert Banner */}
              {error && (
                <div
                  role="alert"
                  aria-live="polite"
                  className="mb-5 rounded-xl p-3.5 text-sm flex items-start gap-3 border bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800/70"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" strokeWidth={1.85} />
                  <div className="flex-1">
                    <p className="font-semibold text-xs sm:text-sm">Sign In Failed</p>
                    <p className="text-xs mt-0.5 text-rose-700 dark:text-rose-300">{error}</p>
                  </div>
                </div>
              )}

              {/* Login Form */}
              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {/* Username Field */}
                <div>
                  <label
                    htmlFor="username"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
                  >
                    Username <span className="text-rose-500 dark:text-rose-400" aria-hidden="true">*</span>
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 dark:text-slate-500">
                      <User className="w-4 h-4" strokeWidth={1.85} />
                    </div>
                    <input
                      ref={usernameRef}
                      type="text"
                      id="username"
                      name="username"
                      autoComplete="username"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      enterKeyHint="next"
                      required
                      aria-invalid={!!fieldErrors.username}
                      aria-describedby={fieldErrors.username ? 'username-error' : undefined}
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        if (fieldErrors.username) {
                          setFieldErrors((prev) => ({ ...prev, username: undefined }));
                        }
                        if (error) setError(null);
                      }}
                      placeholder={import.meta.env.DEV ? "e.g., admin or engr.delacruz" : 'Username'}
                      className={`block w-full rounded-xl border bg-slate-50/60 dark:bg-slate-950/70 pl-11 pr-4 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-colors focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-4 ${
                        fieldErrors.username
                          ? 'border-rose-400 dark:border-rose-500/80 focus:border-rose-500 focus:ring-rose-500/15'
                          : 'border-slate-300 dark:border-slate-700 focus:border-dasureco-teal dark:focus:border-teal-400 focus:ring-dasureco-teal/15 dark:focus:ring-teal-400/20'
                      }`}
                    />
                  </div>
                  {fieldErrors.username && (
                    <p id="username-error" className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                      {fieldErrors.username}
                    </p>
                  )}
                </div>

                {/* Password Field */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="password"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                    >
                      Password <span className="text-rose-500 dark:text-rose-400" aria-hidden="true">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsForgotOpen(true)}
                      className="text-xs font-semibold text-dasureco-teal dark:text-teal-400 hover:text-dasureco-emerald dark:hover:text-emerald-400 transition-colors focus:outline-none focus:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 dark:text-slate-500">
                      <Lock className="w-4 h-4" strokeWidth={1.85} />
                    </div>
                    <input
                      ref={passwordRef}
                      type={showPassword ? 'text' : 'password'}
                      id="password"
                      name="password"
                      autoComplete="current-password"
                      enterKeyHint="done"
                      required
                      aria-invalid={!!fieldErrors.password}
                      aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) {
                          setFieldErrors((prev) => ({ ...prev, password: undefined }));
                        }
                        if (error) setError(null);
                      }}
                      placeholder="••••••••••••"
                      className={`block w-full rounded-xl border bg-slate-50/60 dark:bg-slate-950/70 pl-11 pr-12 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-colors focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-4 ${
                        fieldErrors.password
                          ? 'border-rose-400 dark:border-rose-500/80 focus:border-rose-500 focus:ring-rose-500/15'
                          : 'border-slate-300 dark:border-slate-700 focus:border-dasureco-teal dark:focus:border-teal-400 focus:ring-dasureco-teal/15 dark:focus:ring-teal-400/20'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 dark:text-slate-500 hover:text-dasureco-teal dark:hover:text-teal-400 transition-colors focus:outline-none cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" strokeWidth={1.85} /> : <Eye className="w-4 h-4" strokeWidth={1.85} />}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p id="password-error" className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                      {fieldErrors.password}
                    </p>
                  )}
                </div>

                {/* Remember Me */}
                <div className="flex items-center justify-between pt-0.5">
                  <label className="inline-flex items-center gap-2.5 cursor-pointer select-none group">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 dark:bg-slate-950 text-dasureco-teal focus:ring-dasureco-teal/30 cursor-pointer"
                    />
                    <span className="text-sm text-slate-600 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
                      Keep me signed in
                    </span>
                  </label>
                </div>

                {/* Primary Sign In Button */}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full relative flex items-center justify-center gap-2 rounded-xl bg-dasureco-teal hover:bg-dasureco-teal-dark dark:bg-dasureco-teal dark:hover:bg-[#007a9c] active:scale-[0.99] text-white font-semibold text-sm py-3.5 px-5 shadow-md shadow-dasureco-teal/20 dark:shadow-teal-950/50 transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus:outline-none focus:ring-4 focus:ring-dasureco-gold/50 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-dasureco-gold" strokeWidth={1.85} />
                      <span>Authenticating...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In to Solar Portal</span>
                      <ArrowRight className="w-4 h-4 text-dasureco-gold" strokeWidth={1.85} />
                    </>
                  )}
                </button>
              </form>

              {import.meta.env.DEV && DevelopmentQuickLogin && (
                <React.Suspense fallback={null}>
                  <DevelopmentQuickLogin loading={loading} onLogin={async (user, pass) => {
                    setUsername(user);
                    setPassword(pass);
                    setFieldErrors({});
                    await executeLogin(user, pass);
                  }} />
                </React.Suspense>
              )}

              {/* Support & Live Engine Status Footer */}
              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Need system access? Contact IT / SBU Admin</span>
                <span
                  className={`inline-flex items-center gap-1.5 font-medium ${
                    engineStatus === 'offline'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-dasureco-teal dark:text-teal-400'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      engineStatus === 'online'
                        ? 'bg-dasureco-emerald'
                        : engineStatus === 'offline'
                        ? 'bg-amber-500'
                        : 'bg-slate-400 animate-pulse'
                    }`}
                  />
                  {engineStatus === 'online'
                    ? 'Backend Engine Online'
                    : engineStatus === 'offline'
                    ? 'Backend Engine Offline'
                    : 'Checking Engine...'}
                </span>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Minimal Cooperative Footer */}
      <footer className="relative z-10 py-3 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
        &copy; {currentYear} Davao del Sur Electric Cooperative, Inc. (DASURECO) — Solar Business Unit. All rights reserved.
      </footer>

      {/* Forgot Password Assistance Modal */}
      <ForgotPasswordModal isOpen={isForgotOpen} onClose={() => setIsForgotOpen(false)} />
    </div>
  );
};
