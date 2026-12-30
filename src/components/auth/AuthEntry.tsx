import { useState, useEffect } from 'react';
import { 
  Mail, 
  AtSign, 
  Loader2, 
  AlertCircle, 
  CheckCircle2, 
  ArrowLeft, 
  KeyRound, 
  Clock,
  Eye,
  EyeOff,
  ArrowRight
} from 'lucide-react';
import { AuthMethod, AuthMode, AuthView, LegalDocumentType } from '../../domains/auth/types';
import { 
  signInWithGoogle, 
  signInWithEmail, 
  signUpWithEmail, 
  signInWithUsername, 
  signUpWithUsername,
  sendPasswordResetEmail,
  updatePassword,
  resendVerificationEmail
} from '../../domains/auth/authService';
import { validatePassword, validatePasswordConfirmation, validateEmail } from '../../domains/auth/validation';
import { validateUsername } from '../../domains/identity/validation';
import { LegalModal } from './LegalModal';
import { PWAInstallButton } from '../pwa/PWAInstallButton';

interface AuthEntryProps {
  onAuthSuccess: () => void;
  initialView?: AuthView;
  initialError?: string | null;
  onClearUrlParams?: () => void;
}

function GoogleMark() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.33-2.04 3.05l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.51 0-.72-.06-1.42-.19-2H12z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.96-.89 6.62-2.42l-3.3-2.56c-.91.61-2.08.98-3.32.98-2.55 0-4.71-1.72-5.48-4.04H3.11v2.64C4.76 19.87 8.12 22 12 22z"
      />
      <path
        fill="#4A90E2"
        d="M6.52 13.96A5.96 5.96 0 0 1 6.2 12c0-.68.12-1.34.32-1.96V7.4H3.11A9.98 9.98 0 0 0 2 12c0 1.61.39 3.14 1.11 4.6l3.41-2.64z"
      />
      <path
        fill="#FBBC05"
        d="M12 5.98c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.95 2.98 14.7 2 12 2 8.12 2 4.76 4.13 3.11 7.4l3.41 2.64C7.29 7.7 9.45 5.98 12 5.98z"
      />
    </svg>
  );
}

export function AuthEntry({ 
  onAuthSuccess, 
  initialView = 'signin', 
  initialError = null,
  onClearUrlParams 
}: AuthEntryProps) {
  const [view, setView] = useState<AuthView>(initialView);
  const [method, setMethod] = useState<AuthMethod>('email');
  const [mode, setMode] = useState<AuthMode>(initialView === 'signup' ? 'signup' : 'signin');
  const [loading, setLoading] = useState<boolean>(false);
  const [googleLoading, setGoogleLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  // Active Legal Document Modal
  const [legalDoc, setLegalDoc] = useState<LegalDocumentType | null>(null);

  // Form Fields (email is shared across Email Auth, Username Recovery Email, and Password Reset)
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState('');

  // Resend cooldown timer in seconds
  const [resendCooldown, setResendCooldown] = useState<number>(0);

  useEffect(() => {
    if (initialError) {
      setErrorMessage(initialError);
    }
  }, [initialError]);

  useEffect(() => {
    if (initialView) {
      setView(initialView);
      if (initialView === 'signin' || initialView === 'signup') {
        setMode(initialView);
      }
    }
  }, [initialView]);

  // Resend countdown effect
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  const clearMessages = () => {
    setErrorMessage(null);
    setNoticeMessage(null);
    if (onClearUrlParams) {
      onClearUrlParams();
    }
  };

  const switchView = (newView: AuthView) => {
    setView(newView);
    clearMessages();
  };

  const handleModeChange = (nextMode: AuthMode) => {
    setMode(nextMode);
    setView(nextMode);
    setConfirmPassword('');
    clearMessages();
  };

  const handleMethodChange = (newMethod: AuthMethod) => {
    setMethod(newMethod);
    clearMessages();
  };

  // Google OAuth flow
  const handleGoogleAuth = async () => {
    clearMessages();
    setGoogleLoading(true);
    setLoading(true);
    const res = await signInWithGoogle();
    if (!res.success) {
      setGoogleLoading(false);
      setLoading(false);
      setErrorMessage(res.error || 'Failed to initialize Google authentication.');
    }
  };

  // Email Submit (Sign In or Sign Up)
  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();

    const emailVal = validateEmail(email);
    if (!emailVal.isValid) {
      setErrorMessage(emailVal.error || 'Please enter a valid email.');
      return;
    }

    if (mode === 'signup') {
      const passVal = validatePassword(password);
      if (!passVal.isValid) {
        setErrorMessage(passVal.error || 'Invalid password.');
        return;
      }

      const confirmVal = validatePasswordConfirmation(password, confirmPassword);
      if (!confirmVal.isValid) {
        setErrorMessage(confirmVal.error || 'Passwords do not match.');
        return;
      }
    } else {
      if (!password) {
        setErrorMessage('Please enter your password.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'signin') {
        const res = await signInWithEmail(email, password);
        if (res.success) {
          onAuthSuccess();
        } else {
          setErrorMessage(res.error || 'Invalid credentials.');
        }
      } else {
        const res = await signUpWithEmail(email, password);
        if (res.success) {
          if (res.needsEmailVerification) {
            setPendingVerificationEmail(email.trim().toLowerCase());
            setView('verify_email');
            setResendCooldown(60);
          } else {
            onAuthSuccess();
          }
        } else {
          setErrorMessage(res.error || 'Sign up failed.');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  // Username Submit (Sign In or Sign Up)
  const handleUsernameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();

    const userVal = validateUsername(username);
    if (!userVal.isValid) {
      setErrorMessage(userVal.error || 'Please enter a valid username.');
      return;
    }

    if (mode === 'signup') {
      const emailVal = validateEmail(email);
      if (!emailVal.isValid) {
        setErrorMessage(emailVal.error || 'A valid recovery email address is required.');
        return;
      }

      const passVal = validatePassword(password);
      if (!passVal.isValid) {
        setErrorMessage(passVal.error || 'Invalid password.');
        return;
      }

      const confirmVal = validatePasswordConfirmation(password, confirmPassword);
      if (!confirmVal.isValid) {
        setErrorMessage(confirmVal.error || 'Passwords do not match.');
        return;
      }
    } else {
      if (!password) {
        setErrorMessage('Please enter your password.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'signin') {
        const res = await signInWithUsername(username, password);
        if (res.success) {
          onAuthSuccess();
        } else {
          setErrorMessage(res.error || 'Sign in failed.');
        }
      } else {
        const res = await signUpWithUsername(username, email, password);
        if (res.success) {
          if (res.needsEmailVerification) {
            setPendingVerificationEmail(email.trim().toLowerCase());
            setView('verify_email');
            setResendCooldown(60);
          } else {
            onAuthSuccess();
          }
        } else {
          setErrorMessage(res.error || 'Registration failed.');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  // Forgot Password Submit
  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();

    const emailVal = validateEmail(email);
    if (!emailVal.isValid) {
      setErrorMessage(emailVal.error || 'Please enter a valid recovery email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await sendPasswordResetEmail(email);
      if (res.success) {
        setNoticeMessage(
          'If an account exists with this email, password recovery instructions have been sent. Please check your inbox.'
        );
      } else {
        setErrorMessage(res.error || 'Failed to send recovery instructions.');
      }
    } finally {
      setLoading(false);
    }
  };

  // Reset Password Submit (inside recovery session)
  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();

    const passVal = validatePassword(password);
    if (!passVal.isValid) {
      setErrorMessage(passVal.error || 'Invalid password.');
      return;
    }

    const confirmVal = validatePasswordConfirmation(password, confirmPassword);
    if (!confirmVal.isValid) {
      setErrorMessage(confirmVal.error || 'Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await updatePassword(password);
      if (res.success) {
        setNoticeMessage('Password updated. Entering Tchat...');
        setTimeout(() => {
          onAuthSuccess();
        }, 800);
      } else {
        setErrorMessage(res.error || 'Failed to update password.');
      }
    } finally {
      setLoading(false);
    }
  };

  // Resend verification email
  const handleResendVerification = async () => {
    if (resendCooldown > 0 || !pendingVerificationEmail) return;
    clearMessages();

    setLoading(true);
    try {
      const res = await resendVerificationEmail(pendingVerificationEmail);
      if (res.success) {
        setNoticeMessage('Verification email sent. Please check your inbox and spam folder.');
        setResendCooldown(60);
      } else {
        setErrorMessage(res.error || 'Failed to resend verification email.');
      }
    } finally {
      setLoading(false);
    }
  };

  const isStandardAuthView = view === 'signin' || view === 'signup';

  const inputClass =
    'w-full h-11 px-3.5 rounded-xl bg-[#F2F2F5] border border-transparent focus:border-[#007AFF]/50 focus:bg-white focus:outline-none text-stone-900 text-[15px] placeholder:text-stone-400 transition-colors';
  const passwordInputClass =
    'w-full h-11 pl-3.5 pr-11 rounded-xl bg-[#F2F2F5] border border-transparent focus:border-[#007AFF]/50 focus:bg-white focus:outline-none text-stone-900 text-[15px] placeholder:text-stone-400 transition-colors';
  const primaryBtnClass =
    'w-full h-11 mt-1 flex items-center justify-center gap-2 px-4 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] active:scale-[0.99] text-white text-[14px] font-semibold tracking-tight transition-all shadow-[0_2px_8px_rgba(0,122,255,0.22)] disabled:opacity-50 cursor-pointer';
  const eyeBtnClass =
    'absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-stone-400 hover:text-stone-700 transition-colors cursor-pointer';

  return (
    <div
      id="auth-entry-container"
      className="flex-1 flex flex-col justify-between px-5 pt-5 pb-6 sm:px-6 sm:pt-6 sm:pb-7 overflow-y-auto no-scrollbar select-none bg-[#F2F2F5] text-stone-900"
    >
      {/* Top Bar: Brand Identity & Contextual Actions */}
      <div className="space-y-5">
        <div className="flex items-center justify-between min-h-[40px]">
          <div className="flex items-center gap-2.5">
            <div
              aria-hidden="true"
              className="w-9 h-9 rounded-[11px] bg-stone-900 flex items-center justify-center text-white font-display text-[20px] leading-none shadow-[0_3px_10px_rgba(0,0,0,0.14)]"
            >
              T
            </div>
            <span className="text-[16px] font-semibold tracking-tight text-stone-900">
              Tchat
            </span>
          </div>

          {isStandardAuthView ? (
            <PWAInstallButton variant="compact" tone="light" />
          ) : (
            <button
              id="btn-back-to-signin"
              type="button"
              onClick={() => {
                switchView('signin');
                setMode('signin');
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-white/90 hover:bg-white border border-black/[0.06] shadow-[0_1px_4px_rgba(0,0,0,0.05)] text-[13px] font-medium text-stone-700 hover:text-stone-900 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          )}
        </div>

        {/* Heading */}
        <div className="space-y-1.5 pt-1">
          <h1 className="text-[30px] sm:text-[32px] font-bold leading-[1.1] tracking-tight text-stone-900">
            {view === 'reset_password'
              ? 'Set a new password'
              : view === 'forgot_password'
              ? 'Reset your password'
              : view === 'verify_email'
              ? 'Check your inbox'
              : mode === 'signin'
              ? 'Welcome back'
              : 'Create your account'}
          </h1>

          <p className="text-[14px] text-stone-500 leading-relaxed max-w-[36ch]">
            {view === 'reset_password'
              ? 'Choose a strong password for your Tchat account.'
              : view === 'forgot_password'
              ? 'Enter your account email and we’ll send you a reset link.'
              : view === 'verify_email'
              ? `We sent a confirmation link to ${pendingVerificationEmail || 'your email'}.`
              : mode === 'signin'
              ? 'Pick up today’s chats, circles, and moments.'
              : 'A calmer space for close chats, circles, and everyday moments.'}
          </p>
        </div>
      </div>

      {/* Main Authentication Surface */}
      <div className="my-auto py-5 space-y-3.5">
        {/* Error Notification */}
        {errorMessage && (
          <div
            id="auth-error-banner"
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-red-50 border border-red-200/80 text-red-700 text-[13px] leading-relaxed"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-[#FF3B30] mt-0.5" />
            <div className="flex-1 select-text">{errorMessage}</div>
          </div>
        )}

        {/* Success Notification */}
        {noticeMessage && (
          <div
            id="auth-notice-banner"
            role="status"
            className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-[13px] leading-relaxed"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
            <div className="flex-1 select-text">{noticeMessage}</div>
          </div>
        )}

        {/* VIEW A: RESET PASSWORD (Recovery Session) */}
        {view === 'reset_password' && (
          <form
            id="reset-password-form"
            onSubmit={handleResetPasswordSubmit}
            className="p-5 rounded-[26px] bg-white border border-black/[0.04] shadow-[0_2px_12px_rgba(0,0,0,0.04)] space-y-4"
          >
            <div className="space-y-1.5">
              <label htmlFor="input-new-password" className="text-[13px] font-medium text-stone-700 block">
                New password
              </label>
              <div className="relative">
                <input
                  id="input-new-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters (letters & numbers)"
                  className={passwordInputClass}
                />
                <button
                  id="btn-toggle-new-password"
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className={eyeBtnClass}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="input-confirm-password" className="text-[13px] font-medium text-stone-700 block">
                Confirm new password
              </label>
              <div className="relative">
                <input
                  id="input-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat new password"
                  className={passwordInputClass}
                />
                <button
                  id="btn-toggle-confirm-password"
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  className={eyeBtnClass}
                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              id="btn-submit-reset-password"
              type="submit"
              disabled={loading}
              className={primaryBtnClass}
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin text-white" />
              ) : (
                <>
                  <KeyRound className="w-4 h-4" />
                  <span>Update password</span>
                </>
              )}
            </button>
          </form>
        )}

        {/* VIEW B: FORGOT PASSWORD */}
        {view === 'forgot_password' && (
          <form
            id="forgot-password-form"
            onSubmit={handleForgotPasswordSubmit}
            className="p-5 rounded-[26px] bg-white border border-black/[0.04] shadow-[0_2px_12px_rgba(0,0,0,0.04)] space-y-4"
          >
            <p className="text-[13px] text-stone-500 leading-relaxed">
              We’ll send a reset link to the email address linked to your account.
            </p>

            <div className="space-y-1.5">
              <label htmlFor="input-recovery-address" className="text-[13px] font-medium text-stone-700 block">
                Email address
              </label>
              <input
                id="input-recovery-address"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className={inputClass}
              />
            </div>

            <button
              id="btn-submit-forgot-password"
              type="submit"
              disabled={loading}
              className={primaryBtnClass}
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin text-white" />
              ) : (
                <span>Send reset link</span>
              )}
            </button>
          </form>
        )}

        {/* VIEW C: VERIFY EMAIL PENDING */}
        {view === 'verify_email' && (
          <div className="space-y-3.5 py-1">
            <div className="p-5 rounded-[26px] bg-white border border-black/[0.04] shadow-[0_2px_12px_rgba(0,0,0,0.04)] space-y-4">
              <div className="w-11 h-11 rounded-[14px] bg-[#007AFF]/10 flex items-center justify-center text-[#007AFF]">
                <Mail className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <p className="text-[16px] font-semibold text-stone-900">
                  Confirmation link sent
                </p>
                <p className="text-[13px] text-stone-500 leading-relaxed">
                  Open the link sent to{' '}
                  <span className="text-stone-900 font-medium select-text">{pendingVerificationEmail}</span>{' '}
                  to activate your account, then come back here to sign in.
                </p>
              </div>

              <button
                id="btn-resend-verification"
                type="button"
                onClick={handleResendVerification}
                disabled={loading || resendCooldown > 0}
                className="w-full h-11 flex items-center justify-center gap-2 px-4 rounded-xl bg-[#F2F2F5] hover:bg-[#E8E8ED] text-stone-800 text-[13px] font-medium transition-colors disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-stone-600" />
                ) : resendCooldown > 0 ? (
                  <>
                    <Clock className="w-3.5 h-3.5 text-stone-500" />
                    <span className="tabular-nums">Resend available in {resendCooldown}s</span>
                  </>
                ) : (
                  <span>Resend verification email</span>
                )}
              </button>
            </div>

            <button
              id="btn-return-signin-verified"
              type="button"
              onClick={() => {
                switchView('signin');
                setMode('signin');
              }}
              className="w-full h-11 flex items-center justify-center gap-1.5 text-[13px] font-semibold text-[#007AFF] hover:text-[#0066D6] transition-colors cursor-pointer"
            >
              <span>I’ve verified my email</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* VIEW D & E: STANDARD SIGN IN & SIGN UP */}
        {isStandardAuthView && (
          <div className="p-5 rounded-[26px] bg-white border border-black/[0.04] shadow-[0_2px_12px_rgba(0,0,0,0.04)] space-y-4">
            {/* Primary Mode Switcher (Sign in vs Create account) */}
            <div
              id="auth-mode-selector"
              role="tablist"
              aria-label="Account mode"
              className="grid grid-cols-2 gap-1 p-1 bg-[#F2F2F5] rounded-xl"
            >
              <button
                id="tab-mode-signin"
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => handleModeChange('signin')}
                className={`h-9 rounded-[9px] text-[13px] font-semibold transition-all duration-150 cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-white text-stone-900 shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                    : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                Sign in
              </button>
              <button
                id="tab-mode-signup"
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => handleModeChange('signup')}
                className={`h-9 rounded-[9px] text-[13px] font-semibold transition-all duration-150 cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-white text-stone-900 shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                    : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                Create account
              </button>
            </div>

            {/* Credential Identifier Selector (Email vs Username) */}
            <div className="flex items-center justify-between pt-0.5">
              <span className="text-[13px] font-medium text-stone-700">
                {method === 'username'
                  ? mode === 'signup'
                    ? 'Username'
                    : 'Username'
                  : 'Email'}
              </span>
              <div
                id="auth-method-selector"
                role="tablist"
                aria-label="Credential type"
                className="inline-flex items-center gap-0.5 p-0.5 bg-[#F2F2F5] rounded-lg"
              >
                <button
                  id="tab-method-email"
                  type="button"
                  role="tab"
                  aria-selected={method === 'email'}
                  onClick={() => handleMethodChange('email')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[11px] font-semibold transition-colors cursor-pointer ${
                    method === 'email'
                      ? 'bg-white text-stone-900 shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  <Mail className="w-3 h-3" />
                  <span>Email</span>
                </button>
                <button
                  id="tab-method-username"
                  type="button"
                  role="tab"
                  aria-selected={method === 'username'}
                  onClick={() => handleMethodChange('username')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[11px] font-semibold transition-colors cursor-pointer ${
                    method === 'username'
                      ? 'bg-white text-stone-900 shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  <AtSign className="w-3 h-3" />
                  <span>Username</span>
                </button>
              </div>
            </div>

            {/* Method: Email + Password */}
            {method !== 'username' && (
              <form id="email-auth-form" onSubmit={handleEmailSubmit} className="space-y-3.5">
                <div>
                  <label htmlFor="input-email" className="sr-only">
                    Email address
                  </label>
                  <input
                    id="input-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="input-email-password" className="text-[13px] font-medium text-stone-700 block">
                      Password
                    </label>
                    {mode === 'signin' && (
                      <button
                        id="btn-forgot-password-email"
                        type="button"
                        onClick={() => switchView('forgot_password')}
                        className="text-[12px] font-medium text-[#007AFF] hover:text-[#0066D6] transition-colors cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="input-email-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'signup' ? 'At least 8 characters' : 'Enter your password'}
                      className={passwordInputClass}
                    />
                    <button
                      id="btn-toggle-email-password"
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className={eyeBtnClass}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {mode === 'signup' && (
                  <div className="space-y-1.5">
                    <label htmlFor="input-email-confirm" className="text-[13px] font-medium text-stone-700 block">
                      Confirm password
                    </label>
                    <div className="relative">
                      <input
                        id="input-email-confirm"
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat password"
                        className={passwordInputClass}
                      />
                      <button
                        id="btn-toggle-email-confirm"
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        className={eyeBtnClass}
                        aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  id="btn-submit-email"
                  type="submit"
                  disabled={loading}
                  className={primaryBtnClass}
                >
                  {loading && !googleLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                  ) : (
                    <span>{mode === 'signin' ? 'Sign in' : 'Create account'}</span>
                  )}
                </button>
              </form>
            )}

            {/* Method: Username + Password */}
            {method === 'username' && (
              <form id="username-auth-form" onSubmit={handleUsernameSubmit} className="space-y-3.5">
                <div>
                  <label htmlFor="input-username" className="sr-only">
                    Username
                  </label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-3.5 flex items-center text-[15px] text-stone-400">
                      @
                    </span>
                    <input
                      id="input-username"
                      type="text"
                      required
                      autoCapitalize="none"
                      autoCorrect="off"
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                      placeholder="username"
                      className="w-full h-11 pl-8 pr-3.5 rounded-xl bg-[#F2F2F5] border border-transparent focus:border-[#007AFF]/50 focus:bg-white focus:outline-none text-stone-900 text-[15px] placeholder:text-stone-400 transition-colors"
                    />
                  </div>
                </div>

                {mode === 'signup' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor="input-recovery-email" className="text-[13px] font-medium text-stone-700 block">
                        Recovery email
                      </label>
                      <span className="text-[11px] text-stone-400">Private</span>
                    </div>
                    <input
                      id="input-recovery-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className={inputClass}
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="input-username-password" className="text-[13px] font-medium text-stone-700 block">
                      Password
                    </label>
                    {mode === 'signin' && (
                      <button
                        id="btn-forgot-password-username"
                        type="button"
                        onClick={() => switchView('forgot_password')}
                        className="text-[12px] font-medium text-[#007AFF] hover:text-[#0066D6] transition-colors cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="input-username-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'signup' ? 'At least 8 characters' : 'Enter your password'}
                      className={passwordInputClass}
                    />
                    <button
                      id="btn-toggle-username-password"
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className={eyeBtnClass}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {mode === 'signup' && (
                  <div className="space-y-1.5">
                    <label htmlFor="input-username-confirm" className="text-[13px] font-medium text-stone-700 block">
                      Confirm password
                    </label>
                    <div className="relative">
                      <input
                        id="input-username-confirm"
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat password"
                        className={passwordInputClass}
                      />
                      <button
                        id="btn-toggle-username-confirm"
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        className={eyeBtnClass}
                        aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  id="btn-submit-username"
                  type="submit"
                  disabled={loading}
                  className={primaryBtnClass}
                >
                  {loading && !googleLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                  ) : (
                    <span>{mode === 'signin' ? 'Sign in' : 'Create account'}</span>
                  )}
                </button>
              </form>
            )}

            {/* Direct Single-Tap Google Authentication */}
            <div className="space-y-3 pt-0.5">
              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-black/[0.06]" />
                <span className="text-[11px] font-medium text-stone-400">or</span>
                <div className="h-px flex-1 bg-black/[0.06]" />
              </div>

              <button
                id="btn-google-auth"
                type="button"
                onClick={handleGoogleAuth}
                disabled={loading}
                className="w-full h-11 flex items-center justify-center gap-2.5 px-4 rounded-xl bg-[#F2F2F5] hover:bg-[#E8E8ED] active:scale-[0.99] border border-black/[0.05] text-stone-900 text-[14px] font-medium tracking-tight transition-all disabled:opacity-50 cursor-pointer"
              >
                {googleLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-stone-600" />
                ) : (
                  <GoogleMark />
                )}
                <span>Continue with Google</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Footer: Mode Switch & Legal Acknowledgement */}
      {isStandardAuthView && (
        <div className="pt-3 space-y-2.5 text-center">
          <button
            id="toggle-auth-mode-btn"
            type="button"
            onClick={() => handleModeChange(mode === 'signin' ? 'signup' : 'signin')}
            className="text-[13px] text-stone-500 hover:text-stone-700 transition-colors cursor-pointer"
          >
            {mode === 'signin' ? (
              <span>
                New to Tchat?{' '}
                <span className="text-[#007AFF] font-semibold">
                  Create an account
                </span>
              </span>
            ) : (
              <span>
                Already have an account?{' '}
                <span className="text-[#007AFF] font-semibold">
                  Sign in
                </span>
              </span>
            )}
          </button>

          <p className="text-[11px] text-stone-400 leading-relaxed">
            By continuing, you agree to Tchat’s{' '}
            <button
              id="btn-view-terms"
              type="button"
              onClick={() => setLegalDoc('terms')}
              className="text-stone-600 underline underline-offset-2 hover:text-stone-900 transition-colors cursor-pointer"
            >
              Terms
            </button>{' '}
            and{' '}
            <button
              id="btn-view-privacy"
              type="button"
              onClick={() => setLegalDoc('privacy')}
              className="text-stone-600 underline underline-offset-2 hover:text-stone-900 transition-colors cursor-pointer"
            >
              Privacy Policy
            </button>
            .
          </p>
        </div>
      )}

      {/* Legal Modal Sheet */}
      {legalDoc && (
        <LegalModal
          type={legalDoc}
          onClose={() => setLegalDoc(null)}
        />
      )}
    </div>
  );
}
