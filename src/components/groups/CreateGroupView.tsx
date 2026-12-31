import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronLeft,
  Camera,
  AlertCircle,
  Loader2,
  Trash2,
} from 'lucide-react';
import {
  GroupLifetime,
  GroupVisibility,
  GroupAccessMode,
  CreateGroupInput,
  GroupDetails,
} from '../../domains/groups/types';
import { validateCreateGroupInput } from '../../domains/groups/validation';
import { createGroup, getGroupDetails } from '../../domains/groups/groupsService';
import { validateAvatarFile } from '../../domains/identity/validation';
import { supabase } from '../../lib/supabase';
import { AvatarCropModal } from '../profile/AvatarCropModal';

interface CreateGroupViewProps {
  currentUserId: string;
  onBack: () => void;
  onGroupCreated: (group: GroupDetails) => void;
}

const LIFETIME_OPTIONS: { id: GroupLifetime; label: string }[] = [
  { id: '1_day', label: '1 Day' },
  { id: '3_days', label: '3 Days' },
  { id: '1_week', label: '1 Week' },
];

const VISIBILITY_OPTIONS: { id: GroupVisibility; label: string }[] = [
  { id: 'discoverable', label: 'Discoverable' },
  { id: 'private', label: 'Private' },
];

export function CreateGroupView({
  currentUserId,
  onBack,
  onGroupCreated,
}: CreateGroupViewProps) {
  const [name, setName] = useState('');
  const [reason, setReason] = useState('');
  const [lifetime, setLifetime] = useState<GroupLifetime>('3_days');
  const [visibility, setVisibility] = useState<GroupVisibility>('discoverable');
  const [accessMode, setAccessMode] = useState<GroupAccessMode>('request');
  const [joiningQuestion, setJoiningQuestion] = useState('');
  const [maxSize, setMaxSize] = useState<number>(30);

  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState('');
  const [cropCandidate, setCropCandidate] = useState<File | null>(null);
  const [coverUploadError, setCoverUploadError] = useState<string | null>(null);
  const [coverLoadFailed, setCoverLoadFailed] = useState(false);
  const coverObjectUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (coverObjectUrlRef.current) {
        URL.revokeObjectURL(coverObjectUrlRef.current);
        coverObjectUrlRef.current = null;
      }
    };
  }, []);

  const applyCoverFile = (file: File) => {
    if (coverObjectUrlRef.current) {
      URL.revokeObjectURL(coverObjectUrlRef.current);
    }
    const objectUrl = URL.createObjectURL(file);
    coverObjectUrlRef.current = objectUrl;
    setCoverFile(file);
    setCoverPreviewUrl(objectUrl);
    setCoverUploadError(null);
    setCoverLoadFailed(false);
  };

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Invariant: Private groups cannot be Open
  useEffect(() => {
    if (visibility === 'private' && accessMode === 'open') {
      setAccessMode('request');
    }
  }, [visibility, accessMode]);

  useEffect(() => {
    if (accessMode !== 'question') {
      setJoiningQuestion('');
    }
  }, [accessMode]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const val = validateAvatarFile(file);
    if (!val.isValid) {
      setCoverUploadError(val.error || 'Choose a JPEG, PNG, WebP, or GIF up to 5 MB.');
      return;
    }

    setCoverUploadError(null);
    if (file.type.toLowerCase() === 'image/gif') {
      applyCoverFile(file);
    } else {
      setCropCandidate(file);
    }
  };

  const handleRemoveCover = () => {
    if (coverObjectUrlRef.current) {
      URL.revokeObjectURL(coverObjectUrlRef.current);
      coverObjectUrlRef.current = null;
    }
    setCoverFile(null);
    setCoverPreviewUrl('');
    setCropCandidate(null);
    setCoverUploadError(null);
    setCoverLoadFailed(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setIsSubmitting(true);

    try {
      let finalCoverUrl: string | undefined = undefined;

      if (coverFile && currentUserId && supabase) {
        const ext = coverFile.name.split('.').pop()?.toLowerCase() || 'jpg';
        const cleanExt = ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext) ? ext : 'jpg';
        const filePath = `${currentUserId}/groups/cover-${Date.now()}.${cleanExt}`;

        const { error: uploadErr } = await supabase.storage
          .from('avatars')
          .upload(filePath, coverFile, {
            cacheControl: '3600',
            upsert: true,
          });

        if (uploadErr) {
          setSubmitError(`Could not upload cover photo: ${uploadErr.message}`);
          setIsSubmitting(false);
          return;
        }

        const { data: publicData } = supabase.storage
          .from('avatars')
          .getPublicUrl(filePath);

        finalCoverUrl = publicData?.publicUrl;
      }

      const input: CreateGroupInput = {
        name: name.trim(),
        reason: reason.trim(),
        lifetime,
        visibility,
        access_mode: accessMode,
        joiningQuestion: accessMode === 'question' ? joiningQuestion.trim() : undefined,
        maxSize,
        coverUrl: finalCoverUrl,
      };

      const validation = validateCreateGroupInput(input);
      if (!validation.isValid) {
        setSubmitError(validation.error || 'Please check the highlighted fields.');
        setIsSubmitting(false);
        return;
      }

      const res = await createGroup(input);
      if (res.error || !res.data) {
        setSubmitError(res.error || 'Could not create group. Please try again.');
        setIsSubmitting(false);
        return;
      }

      const groupId = res.data.group_id;
      const detailsRes = await getGroupDetails(groupId);
      if (detailsRes.data) {
        onGroupCreated(detailsRes.data);
      } else {
        const fallbackGroup: GroupDetails = {
          id: groupId,
          name: res.data.name || input.name,
          reason: res.data.reason || input.reason,
          cover_url: input.coverUrl || null,
          lifetime: res.data.lifetime || input.lifetime,
          expires_at: res.data.expires_at || new Date().toISOString(),
          grace_expires_at: res.data.grace_expires_at || new Date().toISOString(),
          visibility: res.data.visibility || input.visibility,
          access_mode: res.data.access_mode || input.access_mode,
          effective_access_mode: res.data.effective_access_mode || input.access_mode,
          joining_question: input.joiningQuestion || null,
          max_size: res.data.max_size || input.maxSize || 30,
          lifecycle_status: 'active',
          member_count: 1,
          admin: {
            username: 'you',
            display_name: 'You',
            avatar_url: null,
          },
          membership: {
            role: 'admin',
            status: 'active',
            joined_at: new Date().toISOString(),
          },
        };
        onGroupCreated(fallbackGroup);
      }
    } catch (err: any) {
      setSubmitError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isNameValid = name.trim().length >= 2 && name.trim().length <= 60;
  const isReasonValid = reason.trim().length >= 3 && reason.trim().length <= 300;
  const isQuestionValid =
    accessMode !== 'question' ||
    (joiningQuestion.trim().length >= 3 && joiningQuestion.trim().length <= 300);
  const canSubmit = !isSubmitting && isNameValid && isReasonValid && isQuestionValid;

  const hasCover = Boolean(coverPreviewUrl && !coverLoadFailed);

  return (
    <div
      id="create-group-view"
      className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#F2F2F5] text-neutral-900"
    >
      {/* Top Header */}
      <header className="shrink-0 px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-2.5 flex items-center justify-between">
        <button
          id="btn-back-from-create-group"
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-transform duration-[120ms] cursor-pointer active:scale-95"
        >
          <ChevronLeft className="w-5 h-5 stroke-[2] -ml-0.5" />
        </button>

        <h1 className="text-[16px] font-semibold tracking-[-0.015em] text-neutral-900">
          New Group
        </h1>

        <div className="w-10 shrink-0" aria-hidden="true" />
      </header>

      {/* Scrollable Form */}
      <form
        onSubmit={handleSubmit}
        className="flex-1 overflow-y-auto px-4 pt-2 pb-[max(2rem,env(safe-area-inset-bottom,0px))] space-y-5"
      >
        {submitError && (
          <div
            id="create-group-error-banner"
            role="alert"
            className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-[16px] bg-rose-50 text-rose-700 text-[13px] leading-snug"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-[#FF3B30]" />
            <span>{submitError}</span>
          </div>
        )}

        {/* Cover Photo */}
        <section id="group-cover-section" className="space-y-2">
          <div
            onClick={() => fileInputRef.current?.click()}
            className="relative w-full h-36 rounded-[24px] ios-tile overflow-hidden flex items-center justify-center cursor-pointer active:opacity-90 transition-opacity"
          >
            {hasCover ? (
              <>
                <img
                  src={coverPreviewUrl}
                  alt="Group cover preview"
                  className="w-full h-full object-cover"
                  onError={() => setCoverLoadFailed(true)}
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveCover();
                  }}
                  aria-label="Remove cover photo"
                  className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center cursor-pointer active:scale-95"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            ) : (
              <div className="flex flex-col items-center gap-1.5 text-neutral-500">
                <div className="w-10 h-10 rounded-full bg-black/[0.05] flex items-center justify-center text-neutral-600">
                  <Camera className="w-5 h-5 stroke-[1.8]" />
                </div>
                <span className="text-[13.5px] font-medium text-neutral-700">
                  Add cover photo
                </span>
              </div>
            )}
          </div>
          {coverUploadError && (
            <p className="px-2 text-[12px] text-[#FF3B30]">{coverUploadError}</p>
          )}
          <input
            id="group-cover-file-input"
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handleFileSelect}
            className="hidden"
          />
        </section>

        {/* Name & Purpose Grouped Card */}
        <section className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
          <div id="group-name-section" className="px-4 py-3 flex items-center gap-2">
            <input
              id="group-name-input"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Group name"
              maxLength={60}
              className="flex-1 min-w-0 bg-transparent text-[15.5px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
            />
            {name.trim().length >= 45 && (
              <span className="text-[11.5px] text-neutral-400 tabular-nums shrink-0">
                {name.trim().length}/60
              </span>
            )}
          </div>

          <div id="group-reason-section" className="px-4 py-3">
            <textarea
              id="group-reason-input"
              required
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="What's this group for?"
              maxLength={300}
              className="w-full bg-transparent text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none resize-none leading-snug"
            />
            {reason.trim().length >= 240 && (
              <p className="text-right text-[11.5px] text-neutral-400 tabular-nums mt-0.5">
                {reason.trim().length}/300
              </p>
            )}
          </div>
        </section>

        {/* Lifetime Segmented Control */}
        <section id="group-lifetime-section" className="space-y-1.5">
          <h2 className="px-2 text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
            Lifetime
          </h2>
          <div className="p-1 rounded-[14px] bg-black/[0.06] grid grid-cols-3 gap-1">
            {LIFETIME_OPTIONS.map((opt) => {
              const isSelected = lifetime === opt.id;
              return (
                <button
                  key={opt.id}
                  id={`lifetime-option-${opt.id}`}
                  type="button"
                  onClick={() => setLifetime(opt.id)}
                  className={`h-9 rounded-[11px] text-[13.5px] font-semibold transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-white text-neutral-900 shadow-sm'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Visibility Segmented Control */}
        <section id="group-visibility-section" className="space-y-1.5">
          <h2 className="px-2 text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
            Visibility
          </h2>
          <div className="p-1 rounded-[14px] bg-black/[0.06] grid grid-cols-2 gap-1">
            {VISIBILITY_OPTIONS.map((opt) => {
              const isSelected = visibility === opt.id;
              return (
                <button
                  key={opt.id}
                  id={`visibility-option-${opt.id}`}
                  type="button"
                  onClick={() => setVisibility(opt.id)}
                  className={`h-9 rounded-[11px] text-[13.5px] font-semibold transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-white text-neutral-900 shadow-sm'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <p className="px-2 text-[12px] text-neutral-500">
            {visibility === 'discoverable'
              ? 'Anyone can find this group in Browse.'
              : 'Hidden from Browse. Invite or request only.'}
          </p>
        </section>

        {/* Joining Method Segmented Control */}
        <section id="group-access-mode-section" className="space-y-1.5">
          <h2 className="px-2 text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
            Joining
          </h2>
          <div className="p-1 rounded-[14px] bg-black/[0.06] grid grid-cols-3 gap-1">
            <button
              id="access-mode-open"
              type="button"
              disabled={visibility === 'private'}
              onClick={() => setAccessMode('open')}
              className={`h-9 rounded-[11px] text-[13.5px] font-semibold transition-all ${
                visibility === 'private'
                  ? 'opacity-35 cursor-not-allowed text-neutral-500'
                  : accessMode === 'open'
                  ? 'bg-white text-neutral-900 shadow-sm cursor-pointer'
                  : 'text-neutral-600 hover:text-neutral-900 cursor-pointer'
              }`}
            >
              Open
            </button>

            <button
              id="access-mode-request"
              type="button"
              onClick={() => setAccessMode('request')}
              className={`h-9 rounded-[11px] text-[13.5px] font-semibold transition-all cursor-pointer ${
                accessMode === 'request'
                  ? 'bg-white text-neutral-900 shadow-sm'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              Request
            </button>

            <button
              id="access-mode-question"
              type="button"
              onClick={() => setAccessMode('question')}
              className={`h-9 rounded-[11px] text-[13.5px] font-semibold transition-all cursor-pointer ${
                accessMode === 'question'
                  ? 'bg-white text-neutral-900 shadow-sm'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              Question
            </button>
          </div>

          {accessMode === 'question' && (
            <div id="joining-question-field" className="pt-1.5">
              <div className="rounded-[20px] ios-tile px-4 py-3">
                <textarea
                  id="input-joining-question"
                  required
                  rows={2}
                  value={joiningQuestion}
                  onChange={(e) => setJoiningQuestion(e.target.value)}
                  placeholder="Ask new members a question..."
                  maxLength={300}
                  className="w-full bg-transparent text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none resize-none leading-snug"
                />
              </div>
            </div>
          )}

          {visibility === 'private' && (
            <p className="px-2 text-[12px] text-neutral-500">
              Private groups require approval or a joining question.
            </p>
          )}
        </section>

        {/* Max Size */}
        <section id="group-max-size-section" className="space-y-1.5">
          <div className="px-2 flex items-center justify-between text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
            <span>Max Members</span>
            <span className="text-neutral-900 font-semibold tabular-nums normal-case text-[13.5px]">
              {maxSize}
            </span>
          </div>
          <div className="px-4 py-3.5 rounded-[22px] ios-tile">
            <input
              id="group-max-size-slider"
              type="range"
              min={2}
              max={30}
              step={1}
              value={maxSize}
              onChange={(e) => setMaxSize(Number(e.target.value))}
              className="w-full h-1.5 bg-black/[0.1] rounded-full appearance-none cursor-pointer accent-[#007AFF]"
            />
          </div>
        </section>

        {/* Submit */}
        <div className="pt-2">
          <button
            id="btn-submit-create-group"
            type="submit"
            disabled={!canSubmit}
            className="w-full h-12 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[15.5px] font-semibold transition-colors cursor-pointer disabled:bg-black/[0.08] disabled:text-neutral-400 disabled:cursor-not-allowed flex items-center justify-center gap-2 active:scale-[0.99]"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Creating...</span>
              </>
            ) : (
              <span>Create Group</span>
            )}
          </button>
        </div>
      </form>

      {cropCandidate && (
        <AvatarCropModal
          file={cropCandidate}
          aspectRatio={2}
          title="Crop Cover"
          confirmLabel="Use Cover"
          onCancel={() => setCropCandidate(null)}
          onConfirm={(croppedFile) => {
            setCropCandidate(null);
            applyCoverFile(croppedFile);
          }}
        />
      )}
    </div>
  );
}
