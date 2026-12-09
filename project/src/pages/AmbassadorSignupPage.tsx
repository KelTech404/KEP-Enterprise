import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { ORG } from '../lib/org';
import { safeErrorMessage } from '../lib/errorMessage';
import {
  CheckCircle2, AlertCircle, ArrowLeft, UserPlus,
  Eye, EyeOff, Loader2, Mail, User, Phone,
  Clock, ShieldCheck
} from 'lucide-react';

interface InviteInfo {
  full_name: string;
  email: string;
  program_affiliation: string;
  expires_at: string;
  is_valid: boolean;
  message: string;
}

type PageState = 'validating' | 'valid' | 'invalid' | 'submitting' | 'success' | 'error';

export function AmbassadorSignupPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') || '';
  const [pageState, setPageState] = useState<PageState>('validating');
  const [inviteInfo, setInviteInfo] = useState<InviteInfo | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    fullName: '',
    phone: '',
  });
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!token) {
      setPageState('invalid');
      setErrorMsg('No invite token provided. Please use the link sent to you by your organization.');
      return;
    }
    validateToken();
  }, [token]);

  async function validateToken() {
    try {
      const { data, error } = await supabase.rpc('validate_ambassador_invite', {
        p_token: token,
      });
      if (error) throw error;
      if (!data || data.length === 0 || !data[0].is_valid) {
        setPageState('invalid');
        setErrorMsg(data?.[0]?.message || 'Invalid invite token');
        return;
      }
      setInviteInfo(data[0]);
      setFormData(prev => ({
        ...prev,
        fullName: data[0].full_name || '',
        email: data[0].email || '',
      }));
      setPageState('valid');
    } catch {
      setPageState('invalid');
      setErrorMsg('Failed to validate invite. Please try again or contact your administrator.');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = formData.fullName.trim();
    if (!trimmedName || trimmedName.split(/\s+/).length < 2) {
      setErrorMsg('Please enter your first and last name.');
      return;
    }
    const trimmedPassword = formData.password.replace(/\s/g, '');
    if (trimmedPassword.length < 8) {
      setErrorMsg('Password must be at least 8 characters.');
      return;
    }
    if (!/[a-zA-Z]/.test(trimmedPassword) || !/\d/.test(trimmedPassword) || !/[^a-zA-Z0-9]/.test(trimmedPassword)) {
      setErrorMsg('Password must include at least one letter, one number, and one symbol.');
      return;
    }
    if (!formData.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    setPageState('submitting');
    try {
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ambassador-signup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({
          token,
          email: formData.email,
          password: trimmedPassword,
          fullName: trimmedName,
          phone: formData.phone.trim() || null,
          programAffiliation: inviteInfo?.program_affiliation || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        // Only the server's own curated message is safe to show verbatim.
        setPageState('error');
        setErrorMsg(
          typeof json.error === 'string' && json.error
            ? json.error
            : 'Signup failed. Please try again.'
        );
        return;
      }

      setPageState('success');
    } catch (err) {
      setPageState('error');
      setErrorMsg(safeErrorMessage(err, 'Signup failed. Please try again.'));
    }
  }

  // ── Validating screen ──
  if (pageState === 'validating') {
    return (
      <div className="min-h-screen bg-[#F7F4EE] flex items-center justify-center px-4">
        <div className="text-center">
          <Loader2 className="w-8 h-8 text-primary mx-auto mb-4 animate-spin" />
          <p className="text-gray-600">Verifying your invitation...</p>
        </div>
      </div>
    );
  }

  // ── Invalid/expired token ──
  if (pageState === 'invalid') {
    return (
      <div className="min-h-screen bg-[#F7F4EE] flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-lg p-8 text-center">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <AlertCircle className="w-8 h-8 text-red-600" />
          </div>
          <h1 className="text-2xl font-bold text-foreground mb-3">Invitation Invalid</h1>
          <p className="text-gray-600 mb-2">{errorMsg}</p>
          <p className="text-sm text-gray-400 mb-6">
            If you believe this is an error, please contact your organization administrator.
          </p>
          <Link to="/" className="inline-flex items-center gap-2 text-primary hover:underline">
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  // ── Success screen ──
  if (pageState === 'success') {
    return (
      <div className="min-h-screen bg-[#F7F4EE] flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-lg p-8 text-center">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="w-8 h-8 text-green-600" />
          </div>
          <h1 className="text-2xl font-bold text-foreground mb-3">Welcome aboard!</h1>
          <p className="text-gray-600 mb-2">
            Your ambassador account has been created. You can now sign in to submit your monthly reports.
          </p>
          <p className="text-sm text-gray-400 mb-6">
            Use the email and password you just set to log in.
          </p>
          <button
            onClick={() => navigate('/login')}
            className="btn-primary inline-flex items-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" />
            Go to Login
          </button>
        </div>
      </div>
    );
  }

  // ── Signup form (valid token) ──
  const expiresAt = inviteInfo?.expires_at
    ? new Date(inviteInfo.expires_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : '';

  return (
    <div className="min-h-screen bg-[#F7F4EE] flex items-center justify-center px-4 py-8">
      <div className="max-w-lg w-full">
        <Link to="/" className="inline-flex items-center gap-2 text-primary hover:underline mb-6">
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </Link>

        <div className="bg-white rounded-2xl shadow-lg p-8">
          {/* Header */}
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-xl bg-accent/10 flex items-center justify-center">
              <UserPlus className="w-6 h-6 text-accent" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">Ambassador Sign-Up</h1>
              <p className="text-sm text-gray-500">{ORG.name}</p>
            </div>
          </div>

          {/* Invite info banner */}
          <div className="bg-accent/5 border border-accent/20 rounded-xl p-4 mb-6">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-accent flex-shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-medium text-foreground">
                  You've been invited{inviteInfo?.full_name ? `, ${inviteInfo.full_name.split(' ')[0]}` : ''}!
                </p>
                {inviteInfo?.program_affiliation && (
                  <p className="text-gray-500 mt-1">
                    Program: <span className="font-medium">{inviteInfo.program_affiliation.toUpperCase()}</span>
                  </p>
                )}
                {expiresAt && (
                  <p className="text-gray-400 mt-1 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    This link expires on {expiresAt}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Error message */}
          {pageState === 'error' && errorMsg && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-red-700">Sign-up failed</p>
                <p className="text-sm text-red-600 mt-1">{errorMsg}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Full Name */}
            <div>
              <label htmlFor="fullName" className="block font-medium mb-2">
                Full Name <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="fullName"
                  type="text"
                  required
                  className="input-field pl-10"
                  value={formData.fullName}
                  onChange={e => setFormData(prev => ({ ...prev, fullName: e.target.value }))}
                  placeholder="First and last name"
                />
              </div>
              <p className="text-xs text-gray-500 mt-1">Enter both a first and last name.</p>
            </div>

            {/* Email */}
            <div>
              <label htmlFor="email" className="block font-medium mb-2">
                Email <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="email"
                  type="email"
                  required
                  className="input-field pl-10"
                  value={formData.email}
                  onChange={e => setFormData(prev => ({ ...prev, email: e.target.value }))}
                  placeholder="your.email@example.com"
                />
              </div>
              <p className="text-xs text-gray-500 mt-1">This will be your login email.</p>
            </div>

            {/* Password */}
            <div>
              <label htmlFor="password" className="block font-medium mb-2">
                Password <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  className="input-field pr-10"
                  value={formData.password}
                  onChange={e => setFormData(prev => ({ ...prev, password: e.target.value }))}
                  placeholder="At least 8 characters"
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
              <p className="text-xs text-gray-500 mt-1">Must be at least 8 characters including letters, numbers, and a symbol.</p>
            </div>

            {/* Phone */}
            <div>
              <label htmlFor="phone" className="block font-medium mb-2">Phone</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="phone"
                  type="tel"
                  className="input-field pl-10"
                  value={formData.phone}
                  onChange={e => {
                    const digits = e.target.value.replace(/[^\d]/g, '').slice(0, 10);
                    let formatted = digits;
                    if (digits.length > 6) formatted = `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
                    else if (digits.length > 3) formatted = `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
                    else if (digits.length > 0) formatted = `(${digits}`;
                    setFormData(prev => ({ ...prev, phone: formatted }));
                  }}
                  placeholder="10-digit number, e.g. 202-555-0123"
                />
              </div>
              <p className="text-xs text-gray-500 mt-1">Enter a 10-digit US phone number. Optional.</p>
            </div>

            {/* Submit */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={pageState === 'submitting'}
                className="btn-primary w-full flex items-center justify-center gap-2 min-h-[48px]"
              >
                {pageState === 'submitting' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Creating your account...
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    Create Ambassador Account
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
