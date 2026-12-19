import React, { useState } from 'react';
import { Cloud, Eye, EyeOff, KeyRound, Palette, RefreshCw, ShieldCheck } from 'lucide-react';
import type { AuthServerStatus } from '../store/useBusinessStore';

interface PortalLoginProps {
  appName?: string;
  authStatus: AuthServerStatus;
  cloudError: string | null;
  refreshing?: boolean;
  onRefresh?: () => Promise<void>;
  onConnectCloud?: () => Promise<void>;
  onClaimAdmin: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onLogin: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onOpenThemeEditor: () => void;
}

export function PortalLogin({
  appName = 'Heebaws',
  authStatus,
  cloudError,
  refreshing = false,
  onRefresh,
  onConnectCloud,
  onClaimAdmin,
  onLogin,
  onOpenThemeEditor,
}: PortalLoginProps) {
  const brandTitle = appName.trim() || 'Heebaws';
  const brandInitial = brandTitle.charAt(0).toUpperCase() || 'H';
  const [forceLoginForm, setForceLoginForm] = useState(false);

  // Unified Sign-In fields (Admin username -> Admin Portal; Leader first name / ID / mobile -> Leader Portal)
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // First-run Admin setup fields
  const [setupUsername, setSetupUsername] = useState(authStatus.adminUsername || 'heebaws');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');

  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const showFirstRunSetup = !authStatus.loading && !authStatus.adminConfigured && !forceLoginForm;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      const res = await onLogin(username, password);
      if (!res.ok) {
        setFormError(res.error || 'Invalid username or password.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (setupPassword.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }
    if (setupPassword !== setupConfirm) {
      setFormError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await onClaimAdmin(setupUsername, setupPassword);
      if (!res.ok) {
        setFormError(res.error || 'Could not create admin account.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center font-display font-bold text-sm">
              {brandInitial}
            </div>
            <span className="font-display font-bold text-lg tracking-tight text-slate-900">
              {brandTitle}
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden sm:inline text-xs font-medium text-slate-500">
              Team Business Manager
            </span>
            {onRefresh && (
              <button
                type="button"
                onClick={() => void onRefresh()}
                disabled={refreshing}
                aria-label="Refresh workspace data"
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{refreshing ? 'Refreshing' : 'Refresh'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenThemeEditor}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 transition-colors"
            >
              <Palette className="w-3.5 h-3.5" />
              Theme
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto px-6 py-8 lg:py-16 grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        <section className="order-2 lg:order-1 lg:col-span-6 space-y-6">
          <p className="text-xs font-medium text-emerald-700 tracking-wide">
            Two-Branch Network &amp; Volume Operations
          </p>
          <h1
            className="text-3xl lg:text-4xl font-bold text-slate-900 tracking-tight leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Team Business Manager for {brandTitle}
          </h1>
          <p className="text-base text-slate-600 leading-relaxed max-w-xl">
            Track Branch 1 and Branch 2 business volume in real time, log direct BV across your tree, and look up any member across your network by name, ID, mobile, or rank.
          </p>

          <div className="pt-4 border-t border-slate-200 grid sm:grid-cols-3 gap-6">
            <div>
              <p className="text-xs text-slate-500">Upline Roll-Up</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                Instant BV Propagation
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Two-Branch Tree</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                Live Branch 1 &amp; 2 Volume
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Rank Protection</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                Upward-Only Rules
              </p>
            </div>
          </div>
        </section>

        <section className="order-1 lg:order-2 lg:col-span-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-md mx-auto lg:ml-auto">
            {(cloudError || formError) && (
              <div
                role="alert"
                className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700"
              >
                {formError || cloudError}
              </div>
            )}

            {showFirstRunSetup ? (
              <form onSubmit={handleSetupSubmit} className="space-y-4">
                <div>
                  <div className="flex items-center gap-2 text-emerald-700 mb-1">
                    <ShieldCheck className="w-4 h-4" />
                    <span className="text-xs font-semibold uppercase tracking-wide">
                      First-Time Setup
                    </span>
                  </div>
                  <h2 className="text-xl font-semibold text-slate-900">
                    Create Admin Login
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Set your administrator username and password to secure the portal.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="setup-username"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Admin Username
                  </label>
                  <input
                    id="setup-username"
                    type="text"
                    value={setupUsername}
                    onChange={(e) => setSetupUsername(e.target.value)}
                    placeholder="admin"
                    autoComplete="username"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="setup-password"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Password (min 6 characters)
                  </label>
                  <div className="relative">
                    <input
                      id="setup-password"
                      type={showPassword ? 'text' : 'password'}
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="Create a strong password"
                      autoComplete="new-password"
                      minLength={6}
                      className="w-full px-3.5 py-2.5 pr-10 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="setup-confirm"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="setup-confirm"
                    type={showPassword ? 'text' : 'password'}
                    value={setupConfirm}
                    onChange={(e) => setSetupConfirm(e.target.value)}
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                    minLength={6}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {busy ? 'Creating Admin...' : 'Save Admin Login & Enter'}
                </button>

                <div className="pt-3 border-t border-slate-100 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setForceLoginForm(true);
                      setFormError(null);
                    }}
                    className="text-xs font-medium text-emerald-700 hover:text-emerald-800"
                  >
                    Already a Leader? Sign in directly
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <h2 className="text-xl font-semibold text-slate-900">
                    Sign In
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Use Google Cloud Sync so every member added appears live on all approved phones.
                  </p>
                </div>

                {onConnectCloud && (
                  <div className="space-y-2.5 pb-4 border-b border-slate-200">
                    <button
                      type="button"
                      onClick={() => void onConnectCloud()}
                      className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
                    >
                      <Cloud className="w-4 h-4" />
                      Connect Firebase Cloud (Google)
                    </button>
                    <p className="text-[11px] text-emerald-800 text-center leading-snug">
                      Recommended: stays connected automatically &amp; syncs every new member live across phones.
                    </p>
                  </div>
                )}

                <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wide pt-0.5">
                  Or Local Device Sign In (This Browser Only)
                </p>

                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    ID Number, Phone Number, or Admin Username
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. 4244898836, 9947311511, or heebaws"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      className="w-full px-3.5 py-2.5 pr-10 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 text-slate-800 text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  <KeyRound className="w-4 h-4 text-slate-600" />
                  {busy ? 'Signing in...' : 'Sign In (Local Only)'}
                </button>

                <div className="text-xs text-slate-500 leading-relaxed pt-3 border-t border-slate-100 space-y-1">
                  <p>
                    <span className="font-semibold text-slate-700">Super Admin:</span> username{' '}
                    <span className="font-mono font-semibold text-slate-800">
                      {authStatus.adminUsername || 'heebaws'}
                    </span>
                  </p>
                  <p>
                    <span className="font-semibold text-slate-700">Admins, Leaders &amp; Members:</span> ID Number or Phone Number · Default password:{' '}
                    <span className="font-mono font-semibold text-slate-800 whitespace-nowrap">BTEAM2015</span>
                  </p>
                </div>

                {!authStatus.loading && !authStatus.adminConfigured && (
                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setForceLoginForm(false);
                        setFormError(null);
                      }}
                      className="text-xs font-medium text-emerald-700 hover:text-emerald-800"
                    >
                      Set up Admin account for the first time
                    </button>
                  </div>
                )}
              </form>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>{brandTitle} Team Business Manager</span>
          <span>Binary Branch Volume &amp; Rank Operations</span>
        </div>
      </footer>
    </div>
  );
}
