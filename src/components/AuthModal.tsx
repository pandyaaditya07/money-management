import { AlertCircle, CheckCircle2, Eye, EyeOff, Lock, Mail, User, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase.ts';

type AuthTab = 'signin' | 'register';

interface AuthModalProps {
  isOpen: boolean;
  initialTab?: AuthTab;
  onClose: () => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function AuthModal({ isOpen, initialTab = 'signin', onClose }: AuthModalProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>(initialTab);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [showCredentialRecovery, setShowCredentialRecovery] = useState(false);
  const [showResendConfirm, setShowResendConfirm] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  function switchTab(tab: AuthTab) {
    setActiveTab(tab);
    setErrorMsg(null);
    setInfoMsg(null);
    setPendingVerificationEmail(null);
    setShowCredentialRecovery(false);
    setShowResendConfirm(false);
  }

  async function handleSignIn(event: FormEvent) {
    event.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setShowCredentialRecovery(false);
    setShowResendConfirm(false);

    if (!supabase || !isSupabaseConfigured) {
      setErrorMsg(
        'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.',
      );
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (error) {
        const lower = error.message.toLowerCase();
        if (lower.includes('email not confirmed')) {
          setErrorMsg(
            'Your email address has not been verified yet. Please check your inbox for the verification link.',
          );
          setShowResendConfirm(true);
        } else if (
          lower.includes('invalid login credentials') ||
          lower.includes('invalid_credentials')
        ) {
          setErrorMsg("Account with this email doesn't exist or password is incorrect");
          setShowCredentialRecovery(true);
        } else {
          setErrorMsg(error.message);
        }
        return;
      }

      setPassword('');
      onClose();
    } catch {
      setErrorMsg('Unable to reach authentication service. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRegister(event: FormEvent) {
    event.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setShowCredentialRecovery(false);
    setShowResendConfirm(false);

    if (!supabase || !isSupabaseConfigured) {
      setErrorMsg(
        'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.',
      );
      return;
    }

    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedUsername) {
      setErrorMsg('Username is required.');
      return;
    }

    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }

    setIsSubmitting(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: {
            username: trimmedUsername,
          },
          emailRedirectTo: window.location.origin,
        },
      });

      if (error) {
        const lower = error.message.toLowerCase();
        if (lower.includes('already registered') || lower.includes('user already exists')) {
          setErrorMsg('An account with this email already exists. Please sign in instead.');
          setShowCredentialRecovery(true);
        } else if (lower.includes('unable to validate email') || lower.includes('invalid')) {
          setErrorMsg('Please provide a valid, reachable email address.');
        } else {
          setErrorMsg(error.message);
        }
        return;
      }

      // Supabase returns empty identities when email is already registered under confirmation mode
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setErrorMsg('An account with this email already exists. Please sign in instead.');
        return;
      }

      if (data.session) {
        setPassword('');
        onClose();
        return;
      }

      setPendingVerificationEmail(trimmedEmail);
      setPassword('');
    } catch {
      setErrorMsg('Unable to create account right now. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResendVerification(targetEmail: string) {
    if (!supabase) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: targetEmail.trim().toLowerCase(),
        options: {
          emailRedirectTo: window.location.origin,
        },
      });
      if (error) {
        setErrorMsg(error.message);
      } else {
        setInfoMsg(`Verification link re-sent to ${targetEmail.trim().toLowerCase()}.`);
      }
    } catch {
      setErrorMsg('Failed to resend verification email.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResetPassword() {
    if (!supabase) return;
    const trimmedEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMsg('Enter your registered email address above to receive a reset link.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: window.location.origin,
      });
      if (error) {
        setErrorMsg(error.message);
      } else {
        setInfoMsg(`Password reset instructions sent to ${trimmedEmail}.`);
      }
    } catch {
      setErrorMsg('Could not send password reset email right now.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Account authentication"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md rounded-[22px] border border-white/10 bg-[#12151E] p-6 shadow-[0_28px_80px_rgba(0,0,0,0.75)] sm:p-7">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white">
              {activeTab === 'signin' ? 'Sign In to Your Budget' : 'Create Your Account'}
            </h2>
            <p className="mt-1 text-xs text-[#8A94A6]">
              Sync your income, split rule, and expenses securely across devices.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="rounded-lg p-1.5 text-[#8A94A6] transition hover:bg-white/5 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!isSupabaseConfigured && (
          <div className="mt-4 rounded-xl border border-[#FBBF24]/30 bg-[#231C11] p-3.5 text-xs leading-relaxed text-[#FCD34D]">
            Supabase keys are not configured in <code>.env</code> yet. You can continue exploring
            locally, or add <code>VITE_SUPABASE_URL</code> and{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> to enable cloud accounts.
          </div>
        )}

        {/* Tab switcher */}
        <div className="mt-5 grid grid-cols-2 rounded-xl border border-white/[0.08] bg-[#090A0F] p-1">
          <button
            type="button"
            onClick={() => switchTab('signin')}
            className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'signin'
                ? 'bg-[#1B2A4A] text-[#60A5FA] shadow-[inset_0_0_0_1px_rgba(59,130,246,0.4)]'
                : 'text-[#8A94A6] hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => switchTab('register')}
            className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'register'
                ? 'bg-[#1B2A4A] text-[#60A5FA] shadow-[inset_0_0_0_1px_rgba(59,130,246,0.4)]'
                : 'text-[#8A94A6] hover:text-white'
            }`}
          >
            Register
          </button>
        </div>

        {/* Pending email verification confirmation state */}
        {pendingVerificationEmail ? (
          <div className="mt-5 space-y-4 rounded-2xl border border-[#10B981]/30 bg-[#0D241F] p-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#34D399]" />
              <div>
                <h3 className="text-sm font-semibold text-white">Verify your email address</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#A7F3D0]">
                  Verification link sent to your email ({pendingVerificationEmail}) — please check
                  your inbox to activate your account.
                </p>
              </div>
            </div>

            {errorMsg && (
              <p className="text-xs font-medium text-[#FB7185]">{errorMsg}</p>
            )}
            {infoMsg && (
              <p className="text-xs font-medium text-[#34D399]">{infoMsg}</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleResendVerification(pendingVerificationEmail)}
                className="rounded-lg border border-white/10 bg-[#090A0F] px-3 py-1.5 text-xs font-medium text-[#E5E7EB] transition hover:border-white/25 disabled:opacity-50 cursor-pointer"
              >
                Resend verification link
              </button>
              <button
                type="button"
                onClick={() => switchTab('signin')}
                className="rounded-lg bg-[#2563EB] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1D4ED8] cursor-pointer"
              >
                Back to Sign In
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={activeTab === 'signin' ? handleSignIn : handleRegister}
            className="mt-5 space-y-4"
            noValidate
          >
            {activeTab === 'register' && (
              <div>
                <label
                  htmlFor="auth-username"
                  className="block text-xs font-medium text-[#9CA3AF]"
                >
                  Username
                </label>
                <div className="mt-1.5 flex items-center rounded-xl border border-white/[0.08] bg-[#090A0F] px-3.5 py-2.5 focus-within:border-[#3B82F6]/60">
                  <User className="mr-2.5 h-4 w-4 text-[#6B7280]" />
                  <input
                    id="auth-username"
                    type="text"
                    autoComplete="name"
                    placeholder="Aditya"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full bg-transparent text-sm text-white placeholder:text-[#4B5563] outline-none"
                    required
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-[#9CA3AF]">
                Email Address
              </label>
              <div className="mt-1.5 flex items-center rounded-xl border border-white/[0.08] bg-[#090A0F] px-3.5 py-2.5 focus-within:border-[#3B82F6]/60">
                <Mail className="mr-2.5 h-4 w-4 text-[#6B7280]" />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-transparent text-sm text-white placeholder:text-[#4B5563] outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-[#9CA3AF]"
              >
                Password
              </label>
              <div className="mt-1.5 flex items-center rounded-xl border border-white/[0.08] bg-[#090A0F] px-3.5 py-2.5 focus-within:border-[#3B82F6]/60">
                <Lock className="mr-2.5 h-4 w-4 text-[#6B7280]" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={activeTab === 'signin' ? 'current-password' : 'new-password'}
                  placeholder={activeTab === 'register' ? 'Minimum 8 characters' : '••••••••'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-transparent text-sm text-white placeholder:text-[#4B5563] outline-none"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="ml-2 text-[#6B7280] transition hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-[#F43F5E]/30 bg-[#26131C] p-3 text-xs text-[#FDA4AF]"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FB7185]" />
                  <span>{errorMsg}</span>
                </div>

                {showCredentialRecovery && activeTab === 'signin' && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-3 pl-6">
                    <button
                      type="button"
                      onClick={() => switchTab('register')}
                      className="font-semibold text-[#60A5FA] hover:underline cursor-pointer"
                    >
                      Create an account →
                    </button>
                    <button
                      type="button"
                      onClick={handleResetPassword}
                      className="font-semibold text-[#FBBF24] hover:underline cursor-pointer"
                    >
                      Reset Password
                    </button>
                  </div>
                )}

                {showResendConfirm && (
                  <div className="mt-2.5 pl-6">
                    <button
                      type="button"
                      onClick={() => handleResendVerification(email)}
                      className="font-semibold text-[#60A5FA] hover:underline cursor-pointer"
                    >
                      Resend verification email →
                    </button>
                  </div>
                )}
              </div>
            )}

            {infoMsg && (
              <div className="rounded-xl border border-[#10B981]/30 bg-[#0D241F] p-3 text-xs text-[#6EE7B7]">
                {infoMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || !isSupabaseConfigured}
              className="w-full rounded-xl bg-[#2563EB] py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(37,99,235,0.4)] transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              {isSubmitting
                ? activeTab === 'signin'
                  ? 'Signing In...'
                  : 'Creating Account...'
                : activeTab === 'signin'
                  ? 'Sign In'
                  : 'Create Account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
