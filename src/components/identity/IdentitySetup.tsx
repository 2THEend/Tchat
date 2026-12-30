import { useState, useEffect, useRef, useCallback } from 'react';
import { 
  User as UserIcon, 
  Loader2, 
  AlertCircle, 
  Check, 
  AtSign, 
  Camera, 
  Trash2, 
  LogOut 
} from 'lucide-react';
import { 
  validateUsername, 
  validateRequiredDisplayName, 
  validateBio, 
  normalizeUsername,
  validateAvatarFile 
} from '../../domains/identity/validation';
import { 
  isUsernameAvailable, 
  completeIdentitySetup,
  uploadAvatar 
} from '../../domains/identity/identityService';
import { TchatProfile } from '../../domains/identity/types';
import { getFeedInitials } from '../../domains/feed/validation';

interface IdentitySetupProps {
  userId: string;
  userEmail?: string | null;
  initialUsername?: string;
  initialDisplayName?: string;
  initialAvatarUrl?: string;
  onIdentityComplete: (profile: TchatProfile) => void;
  onSignOut?: () => void;
}

interface IdentityDraft {
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
}

export function IdentitySetup({ 
  userId, 
  userEmail, 
  initialUsername = '', 
  initialDisplayName = '',
  initialAvatarUrl = '',
  onIdentityComplete,
  onSignOut 
}: IdentitySetupProps) {
  // Session draft key to survive accidental refreshes or mobile backgrounding
  const draftKey = `tchat_identity_draft_${userId}`;

  // Safe draft initialization
  const loadDraft = (): Partial<IdentityDraft> => {
    try {
      if (typeof window === 'undefined') return {};
      const saved = sessionStorage.getItem(draftKey);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  };

  const draft = loadDraft();

  const [displayName, setDisplayName] = useState(draft.displayName ?? initialDisplayName);
  const [username, setUsername] = useState(draft.username ?? initialUsername);
  const [bio, setBio] = useState(draft.bio ?? '');
  
  // Avatar state: can be initial from OAuth, draft, or local file selection
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string>(draft.avatarUrl ?? initialAvatarUrl);
  const [selectedAvatarFile, setSelectedAvatarFile] = useState<File | null>(null);
  const [hasRemovedAvatar, setHasRemovedAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Username checking & availability
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<{
    valid: boolean;
    available?: boolean;
    message?: string;
  }>({ valid: false });

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Persist form draft to sessionStorage on changes
  useEffect(() => {
    try {
      const payload: IdentityDraft = {
        username,
        displayName,
        bio,
        avatarUrl: selectedAvatarFile ? '' : avatarPreviewUrl,
      };
      sessionStorage.setItem(draftKey, JSON.stringify(payload));
    } catch {
      // Gracefully ignore storage quota
    }
  }, [username, displayName, bio, avatarPreviewUrl, selectedAvatarFile, draftKey]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      if (avatarPreviewUrl && avatarPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(avatarPreviewUrl);
      }
    };
  }, [avatarPreviewUrl]);

  // Real-time debounced username validation & availability check
  useEffect(() => {
    const raw = username.trim();
    if (!raw) {
      setUsernameStatus({ valid: false });
      return;
    }

    const validation = validateUsername(raw);
    if (!validation.isValid) {
      setUsernameStatus({ valid: false, message: validation.error });
      return;
    }

    let isCurrent = true;
    setCheckingUsername(true);

    const timer = setTimeout(async () => {
      try {
        const res = await isUsernameAvailable(raw, userId);
        if (!isCurrent) return;

        setCheckingUsername(false);
        if (res.available) {
          setUsernameStatus({ 
            valid: true, 
            available: true, 
            message: `@${normalizeUsername(raw)} is available` 
          });
        } else {
          setUsernameStatus({ 
            valid: false, 
            available: false, 
            message: res.error || `@${normalizeUsername(raw)} is already taken.` 
          });
        }
      } catch {
        if (!isCurrent) return;
        setCheckingUsername(false);
        setUsernameStatus({ 
          valid: true, 
          available: true, 
          message: `@${normalizeUsername(raw)}` 
        });
      }
    }, 300);

    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [username, userId]);

  // Handle avatar file selection from device
  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateAvatarFile(file);
    if (!validation.isValid) {
      setAvatarError(validation.error || 'Please choose a valid JPG, PNG, WebP or GIF under 5MB.');
      return;
    }

    setAvatarError(null);
    if (avatarPreviewUrl && avatarPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }

    setSelectedAvatarFile(file);
    setHasRemovedAvatar(false);
    const objectUrl = URL.createObjectURL(file);
    setAvatarPreviewUrl(objectUrl);
  };

  const handleRemoveAvatar = () => {
    if (avatarPreviewUrl && avatarPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }
    setSelectedAvatarFile(null);
    setHasRemovedAvatar(true);
    setAvatarPreviewUrl('');
    setAvatarError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSignOutClick = () => {
    try {
      sessionStorage.removeItem(draftKey);
    } catch {
      // Ignore
    }
    if (onSignOut) {
      onSignOut();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    // 1. Validate display name
    const nameVal = validateRequiredDisplayName(displayName);
    if (!nameVal.isValid) {
      setSubmitError(nameVal.error || 'Please enter a display name.');
      return;
    }

    // 2. Validate username
    const userVal = validateUsername(username);
    if (!userVal.isValid) {
      setSubmitError(userVal.error || 'Please enter a valid username.');
      return;
    }

    // 3. Validate bio
    const bioVal = validateBio(bio);
    if (!bioVal.isValid) {
      setSubmitError(bioVal.error || 'Bio cannot exceed 200 characters.');
      return;
    }

    if (usernameStatus.available === false) {
      setSubmitError(usernameStatus.message || 'Username is already taken.');
      return;
    }

    setIsSubmitting(true);

    try {
      let finalAvatarUrl: string | undefined = undefined;

      // Upload selected avatar image file to Supabase avatars bucket if chosen
      if (selectedAvatarFile) {
        const uploadRes = await uploadAvatar(selectedAvatarFile, userId);
        if (!uploadRes.success || !uploadRes.publicUrl) {
          setIsSubmitting(false);
          setSubmitError(uploadRes.error || 'Failed to upload photo. You can continue without a photo or try another image.');
          return;
        }
        finalAvatarUrl = uploadRes.publicUrl;
      } else if (!hasRemovedAvatar && avatarPreviewUrl && !avatarPreviewUrl.startsWith('blob:')) {
        finalAvatarUrl = avatarPreviewUrl.trim() || undefined;
      }

      const res = await completeIdentitySetup(
        userId,
        {
          username: username.trim(),
          display_name: displayName.trim(),
          avatar_url: finalAvatarUrl,
          bio: bio.trim() || undefined,
        },
        userEmail
      );

      if (res.success && res.profile) {
        try {
          sessionStorage.removeItem(draftKey);
        } catch {
          // Ignore
        }
        onIdentityComplete(res.profile);
      } else {
        setSubmitError(res.error || 'Failed to complete identity setup. Please check your details and try again.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'An unexpected error occurred during setup.';
      setSubmitError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isFormReady = 
    displayName.trim().length > 0 &&
    displayName.trim().length <= 50 &&
    usernameStatus.valid &&
    usernameStatus.available &&
    !checkingUsername &&
    !isSubmitting;

  const initials = getFeedInitials(displayName, username);

  return (
    <div
      id="identity-setup-container"
      className="flex-1 flex flex-col justify-between px-5 pt-5 pb-6 sm:px-6 sm:pt-6 sm:pb-7 overflow-y-auto no-scrollbar select-none bg-[#F2F2F5] text-stone-900"
    >
      {/* Top Bar: Brand Monogram & Contextual Sign Out */}
      <div className="space-y-5">
        <header
          id="app-status-header"
          className="flex items-center justify-between min-h-[40px]"
        >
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

          {onSignOut && (
            <button
              id="btn-signout-setup"
              type="button"
              onClick={handleSignOutClick}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-white/90 hover:bg-white border border-black/[0.06] shadow-[0_1px_4px_rgba(0,0,0,0.05)] text-[13px] font-medium text-stone-600 hover:text-stone-900 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          )}
        </header>

        {/* Heading */}
        <div className="space-y-1.5 pt-1">
          <h1 className="text-[30px] sm:text-[32px] font-bold leading-[1.1] tracking-tight text-stone-900">
            Set up your profile
          </h1>

          <p className="text-[14px] text-stone-500 leading-relaxed max-w-[36ch]">
            Choose a name and username so people can recognize you.
          </p>
        </div>
      </div>

      {/* Main Interactive Form Surface */}
      <div className="my-auto py-5 space-y-4">
        {/* Error Notification Banner */}
        {submitError && (
          <div
            id="identity-error-banner"
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-red-50 border border-red-200/80 text-red-700 text-[13px] leading-relaxed"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-[#FF3B30] mt-0.5" />
            <div className="flex-1 select-text">{submitError}</div>
          </div>
        )}

        {/* Form Inputs */}
        <form id="identity-setup-form" onSubmit={handleSubmit} className="space-y-4">
          {/* Hidden File Input for Native Avatar Picker */}
          <input
            ref={fileInputRef}
            type="file"
            id="setup-avatar-file-input"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handleAvatarFileChange}
            className="hidden"
          />

          {/* Single Unified Rounded-Square Avatar Picker + Live Name Preview */}
          <div className="flex flex-col items-center text-center p-5 rounded-[26px] bg-white border border-black/[0.04] shadow-[0_2px_12px_rgba(0,0,0,0.04)]">
            <div className="relative">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isSubmitting}
                aria-label="Add or change profile photo"
                className="w-20 h-20 rounded-[22px] bg-[#E8E8ED] border border-black/[0.06] flex items-center justify-center text-stone-600 overflow-hidden shadow-[0_2px_10px_rgba(0,0,0,0.06)] hover:opacity-95 transition-opacity cursor-pointer"
              >
                {avatarPreviewUrl ? (
                  <img
                    src={avatarPreviewUrl}
                    alt="Profile preview"
                    className="w-full h-full object-cover"
                    onError={() => setAvatarPreviewUrl('')}
                  />
                ) : displayName.trim() || username.trim() ? (
                  <span className="text-[24px] font-semibold tracking-tight text-stone-600 select-none">
                    {initials}
                  </span>
                ) : (
                  <UserIcon className="w-8 h-8 stroke-[1.6] text-stone-400" />
                )}
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isSubmitting}
                className="absolute -bottom-1 -right-1 w-7 h-7 rounded-[10px] bg-[#007AFF] hover:bg-[#0066D6] border-2 border-white flex items-center justify-center text-white transition-colors shadow-sm cursor-pointer"
                title="Add or change photo"
                aria-label="Choose photo"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="mt-3 space-y-0.5 max-w-full">
              <div className="text-[16px] font-semibold text-stone-900 truncate">
                {displayName.trim() || 'Your name'}
              </div>
              <div className="text-[13px] text-stone-500 truncate">
                @{normalizeUsername(username) || 'username'}
              </div>
            </div>

            <div className="mt-2.5 flex items-center gap-3 text-[13px]">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isSubmitting}
                className="font-medium text-[#007AFF] hover:text-[#0066D6] transition-colors cursor-pointer"
              >
                {avatarPreviewUrl ? 'Change photo' : 'Add photo'}
              </button>
              {avatarPreviewUrl && (
                <>
                  <span className="text-stone-300" aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-1 font-medium text-[#FF3B30] hover:text-red-700 transition-colors cursor-pointer"
                    aria-label="Remove photo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </>
              )}
            </div>

            {avatarError && (
              <p className="mt-2 text-[12px] text-[#FF3B30]">{avatarError}</p>
            )}
          </div>

          {/* Grouped White Form Fields */}
          <div className="rounded-[24px] bg-white border border-black/[0.04] shadow-[0_2px_12px_rgba(0,0,0,0.04)] divide-y divide-black/[0.06]">
            {/* 1. Display Name */}
            <div className="px-4 py-3.5 space-y-1">
              <div className="flex items-center justify-between">
                <label htmlFor="setup-display-name" className="text-[12px] font-medium text-stone-500 block">
                  Display name
                </label>
                {displayName.trim().length > 35 && (
                  <span className="text-[11px] text-stone-400 tabular-nums">
                    {displayName.trim().length}/50
                  </span>
                )}
              </div>
              <input
                id="setup-display-name"
                type="text"
                required
                autoFocus
                autoCapitalize="words"
                maxLength={50}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Alex Rivera"
                disabled={isSubmitting}
                className="w-full bg-transparent focus:outline-none text-stone-900 text-[15px] placeholder:text-stone-400"
              />
            </div>

            {/* 2. Username Handle */}
            <div className="px-4 py-3.5 space-y-1">
              <label htmlFor="setup-username" className="text-[12px] font-medium text-stone-500 block">
                Username
              </label>

              <div className="relative flex items-center">
                <AtSign className="w-4 h-4 text-stone-400 shrink-0 mr-1" />
                <input
                  id="setup-username"
                  type="text"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck="false"
                  maxLength={24}
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                  placeholder="alex"
                  disabled={isSubmitting}
                  className="w-full bg-transparent pr-7 focus:outline-none text-stone-900 text-[15px] placeholder:text-stone-400"
                />
                <div className="absolute inset-y-0 right-0 flex items-center">
                  {checkingUsername && (
                    <Loader2 className="w-4 h-4 animate-spin text-stone-400" />
                  )}
                  {!checkingUsername && usernameStatus.valid && usernameStatus.available && (
                    <Check className="w-4 h-4 text-emerald-500 stroke-[2.5]" />
                  )}
                  {!checkingUsername && usernameStatus.valid === false && username.trim().length > 0 && (
                    <AlertCircle className="w-4 h-4 text-[#FF3B30]" />
                  )}
                </div>
              </div>

              <div className="min-h-[16px] text-[12px] leading-tight pt-0.5">
                {checkingUsername ? (
                  <span className="text-stone-400">Checking availability...</span>
                ) : usernameStatus.message ? (
                  <span className={usernameStatus.available ? 'text-emerald-600' : 'text-[#FF3B30]'}>
                    {usernameStatus.message}
                  </span>
                ) : (
                  <span className="text-stone-400">3–24 letters, numbers, or underscores.</span>
                )}
              </div>
            </div>

            {/* 3. Bio (Optional) */}
            <div className="px-4 py-3.5 space-y-1">
              <div className="flex items-center justify-between">
                <label htmlFor="setup-bio" className="text-[12px] font-medium text-stone-500 block">
                  Bio (optional)
                </label>
                {bio.length > 150 && (
                  <span className="text-[11px] text-stone-400 tabular-nums">
                    {bio.length}/200
                  </span>
                )}
              </div>
              <textarea
                id="setup-bio"
                rows={2}
                maxLength={200}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="A short line about you..."
                disabled={isSubmitting}
                className="w-full bg-transparent focus:outline-none text-stone-900 text-[15px] placeholder:text-stone-400 resize-none"
              />
            </div>
          </div>

          {/* Primary Submit Button */}
          <button
            id="btn-complete-identity"
            type="submit"
            disabled={!isFormReady}
            className="w-full h-12 mt-1 flex items-center justify-center gap-2 px-4 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] active:scale-[0.99] text-white text-[15px] font-semibold tracking-tight transition-all shadow-[0_2px_10px_rgba(0,122,255,0.24)] disabled:opacity-45 disabled:shadow-none cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Setting up...</span>
              </>
            ) : (
              <span>Enter Tchat</span>
            )}
          </button>
        </form>
      </div>

      {/* Footer Note */}
      <div className="pt-2 text-center">
        <p className="text-[12px] text-stone-400 leading-relaxed">
          You can update your name, photo, and bio anytime in Settings.
        </p>
      </div>
    </div>
  );
}
