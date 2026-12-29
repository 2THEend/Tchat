import React, { useState, useEffect, useRef } from 'react';
import { 
  User as UserIcon, 
  LogOut, 
  Calendar, 
  Shield, 
  Users, 
  ArrowRight, 
  CheckCircle2, 
  Smartphone,
  Pencil,
  Camera,
  Trash2,
  Loader2,
  AlertCircle,
  X,
  Check,
  Ban,
  ChevronRight
} from 'lucide-react';
import { User } from '@supabase/supabase-js';
import { TchatProfile, TchatAccount } from '../../domains/identity/types';
import { 
  validateUsername, 
  validateDisplayName, 
  validateBio, 
  normalizeUsername,
  validateAvatarFile 
} from '../../domains/identity/validation';
import { 
  isUsernameAvailable, 
  updateOwnProfile, 
  uploadAvatar, 
  deleteAvatar 
} from '../../domains/identity/identityService';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { usePWAInstall } from '../pwa/usePWAInstall';

interface ProfileViewProps {
  user: User;
  profile: TchatProfile;
  account: TchatAccount | null;
  connectionsCount: number;
  blockedCount?: number;
  onOpenConnections: () => void;
  onOpenBlocked?: () => void;
  onSignOut: () => void;
  isSigningOut: boolean;
  onProfileUpdated?: (updatedProfile: TchatProfile) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  profile,
  account,
  connectionsCount,
  blockedCount = 0,
  onOpenConnections,
  onOpenBlocked,
  onSignOut,
  isSigningOut,
  onProfileUpdated,
}) => {
  const [showConfirmSignOut, setShowConfirmSignOut] = useState(false);
  const { isInstalled } = usePWAInstall();

  // Edit Mode State
  const [isEditing, setIsEditing] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState(profile.display_name || '');
  const [editUsername, setEditUsername] = useState(profile.username);
  const [editBio, setEditBio] = useState(profile.bio || '');
  
  // Avatar handling
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(profile.avatar_url);
  const [selectedAvatarFile, setSelectedAvatarFile] = useState<File | null>(null);
  const [hasRemovedAvatar, setHasRemovedAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Username availability & validation state
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<{
    valid: boolean;
    available?: boolean;
    message?: string;
  }>({ valid: true, available: true });

  // Form submission state
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Reset form when profile prop changes or when opening edit mode
  const handleStartEditing = () => {
    setEditDisplayName(profile.display_name || '');
    setEditUsername(profile.username);
    setEditBio(profile.bio || '');
    setAvatarPreviewUrl(profile.avatar_url);
    setSelectedAvatarFile(null);
    setHasRemovedAvatar(false);
    setErrorMessage(null);
    setSuccessMessage(null);
    setUsernameStatus({ valid: true, available: true });
    setIsEditing(true);
  };

  const handleCancelEditing = () => {
    if (selectedAvatarFile && avatarPreviewUrl && avatarPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }
    setAvatarPreviewUrl(profile.avatar_url);
    setSelectedAvatarFile(null);
    setHasRemovedAvatar(false);
    setErrorMessage(null);
    setIsEditing(false);
  };

  // Debounced username availability validation
  useEffect(() => {
    if (!isEditing) return;

    const raw = editUsername.trim();
    if (!raw) {
      setUsernameStatus({ valid: false, message: 'Username is required.' });
      return;
    }

    const validation = validateUsername(raw);
    if (!validation.isValid) {
      setUsernameStatus({ valid: false, message: validation.error });
      return;
    }

    // If unchanged from user's current username, mark valid immediately
    if (normalizeUsername(raw) === profile.normalized_username) {
      setUsernameStatus({ valid: true, available: true });
      return;
    }

    let isCurrent = true;
    setCheckingUsername(true);

    const timer = setTimeout(async () => {
      const res = await isUsernameAvailable(raw, user.id);
      if (!isCurrent) return;

      setCheckingUsername(false);
      if (res.available) {
        setUsernameStatus({
          valid: true,
          available: true,
          message: `@${normalizeUsername(raw)} is available`,
        });
      } else {
        setUsernameStatus({
          valid: false,
          available: false,
          message: res.error || 'Username is already taken.',
        });
      }
    }, 350);

    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [editUsername, isEditing, profile.normalized_username, user.id]);

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateAvatarFile(file);
    if (!validation.isValid) {
      setErrorMessage(validation.error || 'Invalid image file.');
      return;
    }

    setErrorMessage(null);
    if (selectedAvatarFile && avatarPreviewUrl && avatarPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }

    setSelectedAvatarFile(file);
    setHasRemovedAvatar(false);
    const objectUrl = URL.createObjectURL(file);
    setAvatarPreviewUrl(objectUrl);
  };

  const handleRemoveAvatar = () => {
    if (selectedAvatarFile && avatarPreviewUrl && avatarPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }
    setSelectedAvatarFile(null);
    setHasRemovedAvatar(true);
    setAvatarPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    // Validation checks
    const userVal = validateUsername(editUsername);
    if (!userVal.isValid) {
      setErrorMessage(userVal.error || 'Invalid username.');
      return;
    }

    const nameVal = validateDisplayName(editDisplayName);
    if (!nameVal.isValid) {
      setErrorMessage(nameVal.error || 'Invalid display name.');
      return;
    }

    const bioVal = validateBio(editBio);
    if (!bioVal.isValid) {
      setErrorMessage(bioVal.error || 'Invalid bio.');
      return;
    }

    if (usernameStatus.available === false) {
      setErrorMessage(usernameStatus.message || 'Username is already taken.');
      return;
    }

    setIsSaving(true);

    try {
      let finalAvatarUrl: string | null = profile.avatar_url;

      // 1. Upload new avatar if selected
      if (selectedAvatarFile) {
        const uploadRes = await uploadAvatar(selectedAvatarFile, user.id);
        if (!uploadRes.success || !uploadRes.publicUrl) {
          setIsSaving(false);
          setErrorMessage(uploadRes.error || 'Failed to upload avatar image.');
          return;
        }
        finalAvatarUrl = uploadRes.publicUrl;

        // Clean up previous storage asset if it was hosted in avatars bucket
        if (profile.avatar_url && profile.avatar_url !== finalAvatarUrl) {
          deleteAvatar(profile.avatar_url, user.id).catch(() => {});
        }
      } else if (hasRemovedAvatar) {
        finalAvatarUrl = null;
        if (profile.avatar_url) {
          deleteAvatar(profile.avatar_url, user.id).catch(() => {});
        }
      }

      // 2. Perform atomic profile update
      const updateRes = await updateOwnProfile({
        username: editUsername.trim(),
        display_name: editDisplayName.trim() || null,
        bio: editBio.trim() || null,
        avatar_url: finalAvatarUrl,
      });

      if (!updateRes.success || !updateRes.profile) {
        setIsSaving(false);
        setErrorMessage(updateRes.error || 'Failed to update profile.');
        return;
      }

      // 3. Success handling
      setIsSaving(false);
      setIsEditing(false);
      setSuccessMessage('Profile updated successfully.');
      setTimeout(() => setSuccessMessage(null), 4000);

      if (onProfileUpdated) {
        onProfileUpdated(updateRes.profile);
      }
    } catch (err: unknown) {
      setIsSaving(false);
      const msg = err instanceof Error ? err.message : 'An error occurred while saving.';
      setErrorMessage(msg);
    }
  };

  const memberDate = profile.created_at
    ? new Date(profile.created_at).toLocaleDateString(undefined, {
        month: 'long',
        year: 'numeric',
      })
    : 'Recently';

  return (
    <div
      id="profile-view-container"
      className="flex-1 overflow-y-auto bg-[#F2F2F5] text-neutral-900 px-5 pt-4 pb-28 space-y-5"
    >
      {/* View Title & Action */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-[28px] font-semibold tracking-tight text-stone-900 leading-tight">
            Profile
          </h1>
          <p className="text-sm text-stone-500">
            Your identity, account, and session.
          </p>
        </div>

        {!isEditing && (
          <button
            id="btn-edit-profile-trigger"
            type="button"
            onClick={handleStartEditing}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-stone-50 border border-black/[0.06] shadow-[0_2px_10px_rgba(0,0,0,0.04)] text-stone-800 text-xs font-medium transition-colors cursor-pointer shrink-0"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>
        )}
      </div>

      {/* Success Notification Banner */}
      {successMessage && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200/80 text-emerald-900 text-xs flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Main Identity Card (View Mode vs. Edit Mode) */}
      {isEditing ? (
        <form
          id="profile-edit-form"
          onSubmit={handleSaveProfile}
          className="p-5 rounded-3xl bg-white border border-black/[0.05] shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-5"
        >
          <div className="flex items-center justify-between pb-3 border-b border-black/[0.06]">
            <h2 className="text-sm font-semibold text-stone-900">
              Edit Your Profile
            </h2>
            <button
              type="button"
              onClick={handleCancelEditing}
              disabled={isSaving}
              className="w-8 h-8 rounded-full flex items-center justify-center text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer"
              title="Cancel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Avatar Upload / Preview */}
          <div className="flex items-center gap-4">
            <div className="relative group shrink-0">
              <div className="w-20 h-20 rounded-2xl bg-stone-100 border border-stone-200/80 flex items-center justify-center text-stone-400 overflow-hidden">
                {avatarPreviewUrl ? (
                  <img
                    src={avatarPreviewUrl}
                    alt="Avatar preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <UserIcon className="w-10 h-10 stroke-[1.5]" />
                )}
              </div>

              {/* Camera Upload Trigger */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isSaving}
                className="absolute inset-0 bg-black/30 hover:bg-black/45 rounded-2xl flex items-center justify-center text-white transition-colors cursor-pointer"
                title="Change photo"
              >
                <Camera className="w-6 h-6 stroke-[1.8]" />
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleAvatarFileChange}
                className="hidden"
                id="profile-avatar-file-input"
              />
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="text-xs font-semibold text-stone-900">
                Profile Photo
              </div>
              <p className="text-[11px] text-stone-500 leading-relaxed">
                JPG, PNG, WebP or GIF up to 5MB.
              </p>
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isSaving}
                  className="text-xs font-medium text-stone-800 hover:text-stone-950 underline underline-offset-2 transition-colors cursor-pointer"
                >
                  Upload new
                </button>
                {avatarPreviewUrl && (
                  <>
                    <span className="text-stone-300">·</span>
                    <button
                      type="button"
                      onClick={handleRemoveAvatar}
                      disabled={isSaving}
                      className="text-xs text-rose-600 hover:text-rose-700 flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Display Name Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="edit-display-name" className="font-medium text-stone-700">
                Display Name
              </label>
              <span className="text-[11px] text-stone-400 tabular-nums">
                {editDisplayName.trim().length} / 50
              </span>
            </div>
            <input
              id="edit-display-name"
              type="text"
              value={editDisplayName}
              onChange={(e) => setEditDisplayName(e.target.value)}
              maxLength={50}
              placeholder="What people call you"
              disabled={isSaving}
              className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 border border-black/[0.08] text-stone-900 placeholder-stone-400 text-xs focus:outline-none focus:border-stone-400 transition-colors"
            />
          </div>

          {/* Username Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="edit-username" className="font-medium text-stone-700">
                Username handle
              </label>
              <span className="text-[11px] text-stone-400 tabular-nums">
                {normalizeUsername(editUsername).length} / 24
              </span>
            </div>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 text-xs font-mono">
                @
              </span>
              <input
                id="edit-username"
                type="text"
                value={editUsername}
                onChange={(e) => setEditUsername(e.target.value)}
                maxLength={25}
                placeholder="username"
                disabled={isSaving}
                className="w-full pl-8 pr-10 py-2.5 rounded-xl bg-stone-50 border border-black/[0.08] text-stone-900 placeholder-stone-400 text-xs font-mono focus:outline-none focus:border-stone-400 transition-colors"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                {checkingUsername ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-stone-400" />
                ) : usernameStatus.valid && usernameStatus.available ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : editUsername.trim() ? (
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                ) : null}
              </div>
            </div>

            {/* Username Status / Helper */}
            {usernameStatus.message && (
              <p className={`text-[11px] ${usernameStatus.available === false || !usernameStatus.valid ? 'text-rose-600' : 'text-stone-500'}`}>
                {usernameStatus.message}
              </p>
            )}
            <p className="text-[11px] text-stone-400">
              3-24 characters containing letters, numbers, or underscores.
            </p>
          </div>

          {/* Bio Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="edit-bio" className="font-medium text-stone-700">
                Bio
              </label>
              <span className="text-[11px] text-stone-400 tabular-nums">
                {editBio.trim().length} / 200
              </span>
            </div>
            <textarea
              id="edit-bio"
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              maxLength={200}
              rows={3}
              placeholder="A few words about yourself..."
              disabled={isSaving}
              className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 border border-black/[0.08] text-stone-900 placeholder-stone-400 text-xs focus:outline-none focus:border-stone-400 transition-colors resize-none leading-relaxed"
            />
          </div>

          {/* Form Error Banner */}
          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200/80 text-rose-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center gap-2 pt-3 border-t border-black/[0.06]">
            <button
              type="button"
              onClick={handleCancelEditing}
              disabled={isSaving}
              className="flex-1 py-2.5 px-4 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-medium transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              id="btn-save-profile"
              type="submit"
              disabled={isSaving || checkingUsername || (usernameStatus.available === false)}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save Changes</span>
              )}
            </button>
          </div>
        </form>
      ) : (
        <div
          id="profile-primary-card"
          className="p-5 rounded-3xl bg-white border border-black/[0.05] shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-4"
        >
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-stone-100 border border-stone-200/70 flex items-center justify-center text-stone-400 overflow-hidden shrink-0">
              {profile.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile.display_name || profile.username}
                  className="w-full h-full object-cover"
                />
              ) : (
                <UserIcon className="w-8 h-8 stroke-[1.6]" />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h2 className="text-lg font-semibold text-stone-900 truncate">
                  {profile.display_name || profile.username}
                </h2>
                <span className="inline-flex items-center text-emerald-600" title="Verified Identity">
                  <CheckCircle2 className="w-4 h-4" />
                </span>
              </div>
              <div className="text-xs text-stone-500 mt-0.5">
                @{profile.username}
              </div>
            </div>
          </div>

          {profile.bio ? (
            <p className="text-sm text-stone-700 leading-relaxed pt-3 border-t border-black/[0.05]">
              {profile.bio}
            </p>
          ) : (
            <p className="text-xs text-stone-400 pt-3 border-t border-black/[0.05]">
              No bio provided yet.
            </p>
          )}

          {/* Member Details */}
          <div className="pt-3 border-t border-black/[0.05] grid grid-cols-2 gap-2 text-xs text-stone-500">
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-stone-400" />
              <span>Joined {memberDate}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-stone-400" />
              <span className="capitalize">{account?.status || 'Active'} status</span>
            </div>
          </div>
        </div>
      )}

      {/* Connections Affordance */}
      <div
        id="profile-connections-section"
        className="p-4 rounded-2xl bg-white border border-black/[0.05] shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-stone-100 border border-stone-200/70 flex items-center justify-center text-stone-600 shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-stone-900">
              Connections
            </h3>
            <p className="text-xs text-stone-500 tabular-nums">
              {connectionsCount} intentional {connectionsCount === 1 ? 'relationship' : 'relationships'}
            </p>
          </div>
        </div>

        <button
          id="btn-profile-manage-connections"
          type="button"
          onClick={onOpenConnections}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-medium transition-colors cursor-pointer shrink-0"
        >
          <span>Manage</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Blocked Users (privacy control tucked calmly under Profile) */}
      {onOpenBlocked && (
        <button
          id="btn-profile-blocked"
          type="button"
          onClick={onOpenBlocked}
          className="w-full p-4 rounded-2xl bg-white hover:bg-stone-50 border border-black/[0.05] shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-stone-100 border border-stone-200/70 flex items-center justify-center text-stone-600 shrink-0">
              <Ban className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-stone-900">
                Blocked
              </h3>
              <p className="text-xs text-stone-500 tabular-nums">
                {blockedCount === 0
                  ? 'No blocked users'
                  : `${blockedCount} blocked ${blockedCount === 1 ? 'user' : 'users'}`}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
        </button>
      )}

      {/* Account Info (Calm, Private Summary) */}
      <div className="p-4 rounded-2xl bg-white border border-black/[0.05] shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-2">
        <h3 className="text-xs font-medium text-stone-500 pb-1">
          Account Details
        </h3>
        <div className="space-y-1 text-xs">
          <div className="flex items-center justify-between py-2 border-b border-black/[0.05]">
            <span className="text-stone-500">Registered Email</span>
            <span className="text-stone-900 text-xs truncate max-w-[200px]">
              {user.email || 'Email not linked'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2 border-b border-black/[0.05]">
            <span className="text-stone-500">Sign-in Provider</span>
            <span className="text-stone-900 capitalize text-xs">
              {user.app_metadata?.provider || 'Email'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2">
            <span className="text-stone-500">Security Model</span>
            <span className="text-stone-700 text-xs">Row-Level Security Active</span>
          </div>
        </div>
      </div>

      {/* Standalone PWA Option (if not installed) */}
      {!isInstalled && (
        <div className="p-4 rounded-2xl bg-white border border-black/[0.05] shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-2.5">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-stone-500" />
            <h3 className="text-xs font-semibold text-stone-900">
              Install Tchat App
            </h3>
          </div>
          <p className="text-xs text-stone-500 leading-relaxed">
            Install to your device home screen for a focused, standalone experience without browser chrome.
          </p>
          <div className="pt-0.5">
            <PWAInstallButton variant="badge" tone="light" />
          </div>
        </div>
      )}

      {/* Sign Out Section */}
      <div className="pt-1">
        {showConfirmSignOut ? (
          <div className="p-4 rounded-2xl bg-white border border-black/[0.06] shadow-[0_2px_10px_rgba(0,0,0,0.04)] space-y-3">
            <div className="space-y-1">
              <h4 className="text-sm font-semibold text-stone-900">
                Confirm sign out?
              </h4>
              <p className="text-xs text-stone-500 leading-relaxed">
                Your session will end. You can sign back in anytime with your credentials.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowConfirmSignOut(false)}
                disabled={isSigningOut}
                className="flex-1 py-2.5 px-3 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                id="btn-confirm-signout"
                type="button"
                onClick={onSignOut}
                disabled={isSigningOut}
                className="flex-1 py-2.5 px-3 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isSigningOut ? 'Signing out...' : 'Sign Out'}
              </button>
            </div>
          </div>
        ) : (
          <button
            id="btn-profile-signout"
            type="button"
            onClick={() => setShowConfirmSignOut(true)}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-white border border-black/[0.05] shadow-[0_2px_10px_rgba(0,0,0,0.03)] hover:border-rose-200 hover:bg-rose-50 text-stone-600 hover:text-rose-700 text-xs font-medium transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out of Tchat</span>
          </button>
        )}
      </div>

      <div className="text-center pt-1 pb-2">
        <p className="text-[11px] text-stone-400">
          Tchat · Intentional social communication
        </p>
      </div>
    </div>
  );
};
