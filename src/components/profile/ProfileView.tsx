import React, { useState, useEffect, useRef } from 'react';
import {
  Users,
  ChevronRight,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Check,
  X,
} from 'lucide-react';
import { User } from '@supabase/supabase-js';
import { TchatProfile, TchatAccount } from '../../domains/identity/types';
import {
  validateUsername,
  validateDisplayName,
  validateBio,
  normalizeUsername,
  validateAvatarFile,
} from '../../domains/identity/validation';
import {
  isUsernameAvailable,
  updateOwnProfile,
  uploadAvatar,
  deleteAvatar,
} from '../../domains/identity/identityService';
import { AvatarCropModal } from './AvatarCropModal';
import { AvatarLightbox } from './AvatarLightbox';
import { getFeedInitials } from '../../domains/feed/validation';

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
  connectionsCount,
  onOpenConnections,
  onProfileUpdated,
}) => {
  // Edit Mode State
  const [isEditing, setIsEditing] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState(profile.display_name || '');
  const [editUsername, setEditUsername] = useState(profile.username);
  const [editBio, setEditBio] = useState(profile.bio || '');

  // Avatar handling
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(profile.avatar_url);
  const [selectedAvatarFile, setSelectedAvatarFile] = useState<File | null>(null);
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);
  const [hasRemovedAvatar, setHasRemovedAvatar] = useState(false);
  const [showAvatarLightbox, setShowAvatarLightbox] = useState(false);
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
    setPendingCropFile(null);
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
    // Reset input so re-selecting the same photo still triggers onChange
    e.target.value = '';
    if (!file) return;

    const validation = validateAvatarFile(file);
    if (!validation.isValid) {
      setErrorMessage(validation.error || 'Invalid image file.');
      return;
    }

    setErrorMessage(null);

    // Keep animated GIFs intact — canvas cropping would flatten them to one frame
    if (file.type.toLowerCase() === 'image/gif') {
      if (selectedAvatarFile && avatarPreviewUrl && avatarPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(avatarPreviewUrl);
      }
      setSelectedAvatarFile(file);
      setHasRemovedAvatar(false);
      setAvatarPreviewUrl(URL.createObjectURL(file));
      return;
    }

    setPendingCropFile(file);
  };

  const handleCropConfirm = (croppedFile: File) => {
    if (selectedAvatarFile && avatarPreviewUrl && avatarPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }
    setPendingCropFile(null);
    setSelectedAvatarFile(croppedFile);
    setHasRemovedAvatar(false);
    setAvatarPreviewUrl(URL.createObjectURL(croppedFile));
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

  const handleSaveProfile = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrorMessage(null);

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

      if (selectedAvatarFile) {
        const uploadRes = await uploadAvatar(selectedAvatarFile, user.id);
        if (!uploadRes.success || !uploadRes.publicUrl) {
          setIsSaving(false);
          setErrorMessage(uploadRes.error || 'Failed to upload photo.');
          return;
        }
        finalAvatarUrl = uploadRes.publicUrl;

        if (profile.avatar_url && profile.avatar_url !== finalAvatarUrl) {
          deleteAvatar(profile.avatar_url, user.id).catch(() => {});
        }
      } else if (hasRemovedAvatar) {
        finalAvatarUrl = null;
        if (profile.avatar_url) {
          deleteAvatar(profile.avatar_url, user.id).catch(() => {});
        }
      }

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

      setIsSaving(false);
      setIsEditing(false);
      setSuccessMessage('Profile updated.');
      setTimeout(() => setSuccessMessage(null), 3500);

      onProfileUpdated?.(updateRes.profile);
    } catch (err: unknown) {
      setIsSaving(false);
      const msg = err instanceof Error ? err.message : 'An error occurred while saving.';
      setErrorMessage(msg);
    }
  };

  const displayName = profile.display_name || profile.username;
  const memberDate = profile.created_at
    ? new Date(profile.created_at).toLocaleDateString(undefined, {
        month: 'long',
        year: 'numeric',
      })
    : 'Recently';

  const hasChanges =
    editDisplayName.trim() !== (profile.display_name || '') ||
    normalizeUsername(editUsername.trim()) !== profile.normalized_username ||
    editBio.trim() !== (profile.bio || '') ||
    Boolean(selectedAvatarFile) ||
    hasRemovedAvatar;

  const canSave =
    hasChanges &&
    !isSaving &&
    !checkingUsername &&
    usernameStatus.valid &&
    usernameStatus.available !== false;

  return (
    <>
      <div
        id="profile-view-container"
        className="flex-1 overflow-y-auto bg-[#F2F2F5] text-neutral-900 px-4 pt-3 pb-32 space-y-4"
      >
        {/* Quiet Saved Toast */}
        {successMessage && (
          <div className="px-3.5 py-2.5 rounded-[16px] bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-[13px] font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Clean Identity Card (no double title, no fake verified badge, no Active Status) */}
        <div
          id="profile-primary-card"
          className="px-5 pt-7 pb-6 rounded-[26px] ios-tile flex flex-col items-center text-center space-y-3"
        >
          {profile.avatar_url ? (
            <button
              type="button"
              onClick={() => setShowAvatarLightbox(true)}
              aria-label="View profile photo"
              className="w-[88px] h-[88px] rounded-[24px] bg-neutral-100 ring-[0.5px] ring-black/10 overflow-hidden shrink-0 cursor-pointer active:scale-[0.97] transition-transform"
            >
              <img
                src={profile.avatar_url}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </button>
          ) : (
            <div className="w-[88px] h-[88px] rounded-[24px] bg-neutral-100 ring-[0.5px] ring-black/10 flex items-center justify-center text-neutral-600 overflow-hidden shrink-0">
              <span className="text-[24px] font-semibold uppercase">
                {getFeedInitials(profile.display_name, profile.username)}
              </span>
            </div>
          )}

          <div className="space-y-0.5 max-w-full">
            <h2 className="text-[22px] font-semibold tracking-[-0.025em] text-neutral-900 truncate px-2">
              {displayName}
            </h2>
            <p className="text-[14px] text-neutral-500">
              @{profile.username}
            </p>
          </div>

          {profile.bio ? (
            <p className="text-[14.5px] text-neutral-700 leading-relaxed max-w-[290px] pt-0.5">
              {profile.bio}
            </p>
          ) : (
            <button
              type="button"
              onClick={handleStartEditing}
              className="text-[13.5px] text-[#007AFF] font-medium hover:opacity-80 cursor-pointer"
            >
              Add a bio
            </button>
          )}

          <p className="text-[12.5px] text-neutral-400">
            Joined {memberDate}
          </p>

          <button
            id="btn-edit-profile-trigger"
            type="button"
            onClick={handleStartEditing}
            className="mt-1 h-10 px-6 rounded-full bg-white hover:bg-[#007AFF]/[0.06] border border-[#007AFF]/45 text-[#007AFF] text-[14px] font-semibold transition-all cursor-pointer active:scale-[0.98]"
          >
            Edit Profile
          </button>
        </div>

        {/* Clean Connections Shortcut */}
        <button
          id="btn-profile-manage-connections"
          type="button"
          onClick={onOpenConnections}
          className="w-full p-4 rounded-[22px] ios-tile hover:bg-[#FAFAFC] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer active:scale-[0.99]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[10px] bg-[#007AFF]/[0.1] flex items-center justify-center text-[#007AFF] shrink-0">
              <Users className="w-[18px] h-[18px] stroke-[2]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[15.5px] font-semibold text-neutral-900">
                Connections
              </h3>
              <p className="text-[13px] text-neutral-500 tabular-nums">
                {connectionsCount} {connectionsCount === 1 ? 'connection' : 'connections'}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
        </button>
      </div>

      {/* Full-Height Light iOS Edit Profile Sheet (sits cleanly above bottom tab bar) */}
      {isEditing && (
        <div
          id="profile-edit-overlay"
          className="absolute inset-0 z-40 bg-[#F2F2F5] text-neutral-900 flex flex-col overflow-hidden"
        >
          <header className="px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-3 flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={handleCancelEditing}
              disabled={isSaving}
              className="h-9 px-2 text-[15.5px] font-medium text-neutral-600 hover:text-neutral-900 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>

            <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-neutral-900">
              Edit Profile
            </h2>

            <button
              id="btn-save-profile"
              type="button"
              onClick={() => handleSaveProfile()}
              disabled={!canSave}
              className="h-9 px-4 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[14px] font-semibold transition-colors disabled:bg-black/[0.07] disabled:text-neutral-400 disabled:hover:bg-black/[0.07] disabled:cursor-not-allowed cursor-pointer active:scale-95"
            >
              {isSaving ? 'Saving...' : 'Save'}
            </button>
          </header>

          <form
            id="profile-edit-form"
            onSubmit={handleSaveProfile}
            className="flex-1 overflow-y-auto px-4 pt-3 pb-[max(2rem,env(safe-area-inset-bottom,0px))] space-y-5"
          >
            {/* Avatar Editor */}
            <div className="flex flex-col items-center gap-3 py-2">
              <div className="w-[92px] h-[92px] rounded-[24px] bg-neutral-200/70 ring-[0.5px] ring-black/10 flex items-center justify-center text-neutral-600 overflow-hidden shrink-0">
                {avatarPreviewUrl ? (
                  <img
                    src={avatarPreviewUrl}
                    alt="Preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[24px] font-semibold uppercase">
                    {getFeedInitials(editDisplayName || profile.display_name, editUsername || profile.username)}
                  </span>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleAvatarFileChange}
                className="hidden"
              />

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-10 px-5 rounded-full bg-white border border-[#007AFF]/40 shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-[#007AFF]/[0.06] text-[14px] font-semibold text-[#007AFF] transition-all cursor-pointer active:scale-[0.98]"
                >
                  Change Photo
                </button>
                {avatarPreviewUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    className="h-10 px-4 rounded-full text-[14px] font-medium text-[#FF3B30] hover:bg-rose-50 transition-all cursor-pointer active:scale-[0.98]"
                  >
                    Remove
                  </button>
                )}
              </div>
              <p className="text-[12px] text-neutral-400 text-center">
                {selectedAvatarFile?.type.toLowerCase() === 'image/gif'
                  ? 'Animated GIFs keep their animation without cropping.'
                  : 'JPG, PNG, WebP or GIF up to 5MB'}
              </p>
            </div>

            {errorMessage && (
              <div className="px-3.5 py-2.5 rounded-[16px] bg-rose-50 border border-rose-200/80 text-[13px] text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Clean Grouped Form Fields */}
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-2">
                  <label htmlFor="edit-display-name" className="text-[13px] font-medium text-neutral-500">
                    Display Name
                  </label>
                  <span className="text-[12px] text-neutral-400 tabular-nums">
                    {editDisplayName.length}/50
                  </span>
                </div>
                <input
                  id="edit-display-name"
                  type="text"
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  maxLength={50}
                  placeholder="Your name"
                  className="w-full h-12 px-4 rounded-[16px] bg-white text-[15.5px] text-neutral-900 placeholder:text-neutral-400 ring-[0.5px] ring-black/[0.08] focus:outline-none focus:ring-2 focus:ring-black/[0.14] transition-shadow"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-2">
                  <label htmlFor="edit-username" className="text-[13px] font-medium text-neutral-500">
                    Username
                  </label>
                  <span className="text-[12px] text-neutral-400 tabular-nums">
                    {editUsername.length}/24
                  </span>
                </div>
                <div className="relative flex items-center">
                  <span className="absolute left-4 text-[15.5px] text-neutral-400 select-none">
                    @
                  </span>
                  <input
                    id="edit-username"
                    type="text"
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    maxLength={24}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="w-full h-12 pl-8 pr-10 rounded-[16px] bg-white text-[15.5px] text-neutral-900 ring-[0.5px] ring-black/[0.08] focus:outline-none focus:ring-2 focus:ring-black/[0.14] transition-shadow"
                  />
                  <div className="absolute right-3.5">
                    {checkingUsername ? (
                      <Loader2 className="w-4 h-4 text-neutral-400 animate-spin" />
                    ) : usernameStatus.valid && usernameStatus.available !== false ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <X className="w-4 h-4 text-[#FF3B30]" />
                    )}
                  </div>
                </div>
                <p
                  className={`px-2 text-[12px] ${
                    !usernameStatus.valid || usernameStatus.available === false
                      ? 'text-[#FF3B30]'
                      : usernameStatus.message
                      ? 'text-emerald-700'
                      : 'text-neutral-400'
                  }`}
                >
                  {usernameStatus.message || '3–24 letters, numbers, or underscores.'}
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-2">
                  <label htmlFor="edit-bio" className="text-[13px] font-medium text-neutral-500">
                    Bio
                  </label>
                  <span className="text-[12px] text-neutral-400 tabular-nums">
                    {editBio.length}/200
                  </span>
                </div>
                <textarea
                  id="edit-bio"
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  maxLength={200}
                  rows={3}
                  placeholder="Write a short bio"
                  className="w-full px-4 py-3 rounded-[16px] bg-white text-[15px] text-neutral-900 placeholder:text-neutral-400 ring-[0.5px] ring-black/[0.08] focus:outline-none focus:ring-2 focus:ring-black/[0.14] resize-none transition-shadow leading-relaxed"
                />
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Square Avatar Cropper for JPG/PNG/WebP */}
      {pendingCropFile && (
        <AvatarCropModal
          file={pendingCropFile}
          onCancel={() => setPendingCropFile(null)}
          onConfirm={handleCropConfirm}
        />
      )}

      {/* Full-size Profile Photo Viewer */}
      {showAvatarLightbox && profile.avatar_url && (
        <AvatarLightbox
          src={profile.avatar_url}
          alt={displayName}
          onClose={() => setShowAvatarLightbox(false)}
        />
      )}
    </>
  );
};
