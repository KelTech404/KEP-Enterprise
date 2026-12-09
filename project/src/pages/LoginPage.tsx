import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { supabase } from '../lib/supabase';
import { ORG } from '../lib/org';
import { Users, Lock, Mail, AlertCircle, ArrowLeft, FlaskConical, ChevronDown, ChevronUp, Eye, EyeOff, CheckCircle2, RotateCcw } from 'lucide-react';

interface DemoCredential {
  role: string;
  email: string;
  description: string;
}

export function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [demoCredentials, setDemoCredentials] = useState<DemoCredential[]>([]);
  const [demoLoading, setDemoLoading] = useState(true);
  const [settingUp, setSettingUp] = useState(false);
  const [showDemo, setShowDemo] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [setupNotice, setSetupNotice] = useState<string | null>(null);
  const [issuedPasswords, setIssuedPasswords] = useState<{ email: string; password: string }[]>([]);

  const [mode, setMode] = useState<'signin' | 'forgot' | 'new-password'>('signin');
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [newPasswordError, setNewPasswordError] = useState<string | null>(null);
  const [newPasswordLoading, setNewPasswordLoading] = useState(false);

  useEffect(() => {
    loadDemoCredentials();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setMode('new-password');
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function loadDemoCredentials() {
    setDemoLoading(true);
    try {
      const { data } = await supabase
        .from('demo_credentials')
        .select('role, email, description')
        .order('role');
      setDemoCredentials(data || []);
    } catch {
      setDemoCredentials([]);
    } finally {
      setDemoLoading(false);
    }
  }

  async function setupDemoAccounts() {
    setSettingUp(true);
    setSetupNotice(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;

      if (!accessToken) {
        setSetupNotice('Sign in as a founder or administrator first to set up test accounts.');
        return;
      }

      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/setup-demo-users`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );
      if (!res.ok) {
        setSetupNotice(
          res.status === 401 || res.status === 403
            ? 'Only a founder or administrator can set up test accounts.'
            : 'Test accounts could not be set up. Please try again.'
        );
        return;
      }
      await loadDemoCredentials();
      try {
        const json = await res.json();
        const issued = (json?.results || [])
          .filter((r: { password?: string }) => typeof r.password === 'string' && r.password.length > 0)
          .map((r: { email: string; password: string }) => ({ email: r.email, password: r.password }));
        setIssuedPasswords(issued);
      } catch {
        setIssuedPasswords([]);
      }
      setShowDemo(true);
    } catch {
      setSetupNotice('Test accounts could not be set up. Please try again.');
    } finally {
      setSettingUp(false);
    }
  }

  function useCredential(cred: DemoCredential) {
    setEmail(cred.email);
    setPassword('');
    setError(null);
  }

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    setResetLoading(true);
    setError(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(resetEmail.trim(), {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) throw error;
      setResetSent(true);
    } catch {
      setError('Could not send the reset email. Please try again in a moment.');
    } finally {
      setResetLoading(false);
    }
  }

  async function handleNewPassword(e: React.FormEvent) {
    e.preventDefault();
    setNewPasswordError(null);
    if (newPassword.length < 8) {
      setNewPasswordError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setNewPasswordError('Passwords do not match.');
      return;
    }
    setNewPasswordLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      navigate('/home', { replace: true });
    } catch {
      setNewPasswordError('Could not update the password. The reset link may have expired — request a new one.');
    } finally {
      setNewPasswordLoading(false);
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const result = await signIn(email, password);

    if (result.error) {
      setError('Invalid email or password. Please try again.');
      setLoading(false);
    } else {
      navigate('/home', { replace: true });
    }
  };

  const roleLabel: Record<string, string> = {
    staff: 'Staff',
    founder: 'Founder',
    admin: 'Admin',
    coordinator: 'Coordinator',
  };

  return (
    <div className="min-h-screen bg-background flex flex-col justify-center px-4 py-12">
      <div className="max-w-md mx-auto w-full">
        <Link to="/" className="inline-flex items-center gap-2 text-primary hover:underline mb-6">
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </Link>

        {/* Header */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-primary rounded-xl flex items-center justify-center mx-auto mb-4 shadow-md">
            <Users className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">{ORG.name}</h1>
          <p className="text-gray-500 mt-1 text-sm">Staff &amp; Executive Portal</p>
        </div>

        {/* Forgot Password */}
        {mode === 'forgot' && (
          <div className="card">
            <form onSubmit={handleForgotPassword} className="space-y-5">
              <h2 className="text-lg font-semibold text-foreground">Reset your password</h2>
              {resetSent ? (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="text-green-800 text-sm font-medium">Check your email</p>
                    <p className="text-green-700 text-sm mt-1 leading-relaxed">
                      If an account exists for {resetEmail.trim()}, a password reset link is on its way.
                      The link works once and expires after a short time.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-sm text-gray-600 leading-relaxed">
                    Enter the email for your account and we will send you a link to set a new password.
                  </p>
                  <div>
                    <label htmlFor="reset-email" className="block font-medium text-sm mb-1.5">Email address</label>
                    <div className="relative">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        id="reset-email"
                        type="email"
                        required
                        autoComplete="email"
                        className="input-field pl-11"
                        placeholder="your@email.com"
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={resetLoading}
                    className="btn-primary w-full flex items-center justify-center gap-2"
                  >
                    {resetLoading ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        Sending...
                      </>
                    ) : (
                      'Send reset link'
                    )}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setResetSent(false);
                  setError(null);
                }}
                className="text-sm text-primary hover:underline mx-auto block"
              >
                Back to sign in
              </button>
            </form>
          </div>
        )}

        {/* Set New Password (opens from the email reset link) */}
        {mode === 'new-password' && (
          <div className="card">
            <form onSubmit={handleNewPassword} className="space-y-5">
              <h2 className="text-lg font-semibold text-foreground">Choose a new password</h2>
              {newPasswordError && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                  <p className="text-red-700 text-sm">{newPasswordError}</p>
                </div>
              )}
              <div>
                <label htmlFor="new-password" className="block font-medium text-sm mb-1.5">New password</label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    id="new-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    className="input-field pl-11 pr-11"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                    aria-label={showPassword ? 'Hide new password' : 'Show new password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-xs text-gray-500 mt-1.5">Must be at least 8 characters.</p>
              </div>
              <div>
                <label htmlFor="confirm-new-password" className="block font-medium text-sm mb-1.5">Confirm new password</label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    id="confirm-new-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    className="input-field pl-11"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={newPasswordLoading}
                className="btn-primary w-full flex items-center justify-center gap-2"
              >
                {newPasswordLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Updating...
                  </>
                ) : (
                  'Update password and sign in'
                )}
              </button>
            </form>
          </div>
        )}

        {/* Login Form */}
        {mode === 'signin' && (
        <div className="card">
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                <p className="text-red-700 text-sm">{error}</p>
              </div>
            )}

            <div>
              <label className="block font-medium text-sm mb-1.5">Email</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="email"
                  required
                  className="input-field pl-11"
                  placeholder="your@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-sm mb-1.5">Password</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  className="input-field pl-11 pr-11"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Signing in...
                </>
              ) : (
                'Sign In'
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('forgot');
                setError(null);
              }}
              className="text-sm text-primary hover:underline mx-auto block"
            >
              Forgot password?
            </button>
          </form>
        </div>
        )}

        {/* Test Access Panel */}
        <div className={mode === 'signin' ? 'mt-4' : 'hidden'}>
          {issuedPasswords.length > 0 && (
            <div className="mb-3 border border-amber-300 bg-amber-50 rounded-xl p-4">
              <p className="flex items-start gap-2 text-xs text-amber-800 mb-2">
                <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" aria-hidden="true" />
                <span>
                  These passwords are shown once and are not stored anywhere. Copy them now
                  and share them securely &mdash; reload the page and they are gone.
                </span>
              </p>
              <ul className="space-y-1">
                {issuedPasswords.map(item => (
                  <li key={item.email} className="text-xs text-amber-900 break-all">
                    <span className="font-medium">{item.email}</span>{' '}&mdash;{' '}
                    <span className="font-mono">{item.password}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {demoLoading ? null : demoCredentials.length > 0 ? (
            <div className="border border-gray-200 rounded-xl overflow-hidden bg-white">
              <button
                type="button"
                onClick={() => setShowDemo(v => !v)}
                className="w-full flex items-center justify-between px-4 py-3 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
              >
                <span className="flex items-center gap-2 font-medium">
                  <FlaskConical className="w-4 h-4 text-secondary" />
                  Test Access
                </span>
                {showDemo
                  ? <ChevronUp className="w-4 h-4 text-gray-400" />
                  : <ChevronDown className="w-4 h-4 text-gray-400" />
                }
              </button>

              {showDemo && (
                <div className="border-t border-gray-100 divide-y divide-gray-100">
                  <div className="px-4 py-3 bg-gray-50 border-b border-gray-100">
                    <p className="text-xs text-gray-500 leading-snug mb-2">
                      Lost a test password? A founder or administrator can generate fresh
                      one-time passwords for every test account below. You must be signed in
                      as founder or admin to do this.
                    </p>
                    {setupNotice && (
                      <p role="status" className="flex items-start gap-1.5 text-xs text-amber-700 mb-2">
                        <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" aria-hidden="true" />
                        <span>{setupNotice}</span>
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={setupDemoAccounts}
                      disabled={settingUp}
                      className="text-xs font-medium text-primary border border-primary/30 px-3 py-1.5 rounded-lg hover:bg-primary/5 transition-colors disabled:opacity-60"
                    >
                      {settingUp ? (
                        <span className="flex items-center gap-2">
                          <div className="w-3 h-3 border-2 border-primary border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                          Resetting passwords...
                        </span>
                      ) : (
                        <span className="flex items-center gap-1.5">
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          Reset all test passwords
                        </span>
                      )}
                    </button>
                  </div>
                  <p className="px-4 py-3 text-xs text-gray-500 leading-snug">
                    Passwords are not shown here for security. Choose an account to fill in its
                    email address, then enter the password given to you by an administrator.
                  </p>
                  {demoCredentials.map(cred => (
                    <div key={cred.role} className="px-4 py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                            cred.role === 'founder' || cred.role === 'admin'
                              ? 'bg-amber-100 text-amber-700'
                              : cred.role === 'coordinator'
                                ? 'bg-purple-100 text-purple-700'
                                : 'bg-primary/10 text-primary'
                          }`}>
                            {roleLabel[cred.role] ?? cred.role}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 leading-snug">{cred.description}</p>
                        <p className="text-xs text-gray-400 leading-snug mt-1 break-all">{cred.email}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => useCredential(cred)}
                        className="flex-shrink-0 text-xs font-medium text-primary border border-primary/30 px-3 py-1.5 rounded-lg hover:bg-primary/5 transition-colors"
                      >
                        Fill email
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
            {setupNotice && (
              <p role="status" className="mb-2 flex items-start gap-2 text-xs text-amber-700">
                <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" aria-hidden="true" />
                <span>{setupNotice}</span>
              </p>
            )}
            <button
              type="button"
              onClick={setupDemoAccounts}
              disabled={settingUp}
              className="w-full flex items-center justify-center gap-2 py-2.5 text-sm text-gray-500 border border-dashed border-gray-300 rounded-xl hover:border-gray-400 hover:text-gray-600 transition-colors"
            >
              {settingUp ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                  Initializing test accounts...
                </>
              ) : (
                <>
                  <FlaskConical className="w-3.5 h-3.5" />
                  Initialize Test Access
                </>
              )}
            </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
