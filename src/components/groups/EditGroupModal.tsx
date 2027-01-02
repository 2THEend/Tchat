import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Globe, Loader2, Lock, Trash2, Users, X } from 'lucide-react';
import {
  GroupAccessMode,
  GroupDetails,
  GroupVisibility,
} from '../../domains/groups/types';
import { updateGroupDetails } from '../../domains/groups/adminControlsService';
import { formatGroupError } from '../../domains/groups/validation';

interface EditGroupModalProps {
  group: GroupDetails;
  currentUserId: string;
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export const EditGroupModal: React.FC<EditGroupModalProps> = ({
  group,
  currentUserId,
  isOpen,
  onClose,
  onSaved,
}) => {
  const [name, setName] = useState(group.name);
  const [reason, setReason] = useState(group.reason);
  const [visibility, setVisibility] = useState<GroupVisibility>(group.visibility);
  const [accessMode, setAccessMode] = useState<GroupAccessMode>(group.access_mode);
  const [joiningQuestion, setJoiningQuestion] = useState(group.joining_question || '');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(group.cover_url);
  const [clearCover, setClearCover] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(group.name);
    setReason(group.reason);
    setVisibility(group.visibility);
    setAccessMode(group.access_mode);
    setJoiningQuestion(group.joining_question || '');
    setCoverFile(null);
    setCoverPreviewUrl(group.cover_url);
    setClearCover(false);
    setError(null);
  }, [isOpen, group]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  if (!isOpen) return null;

  const handleCoverPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Cover photo must be under 5 MB.');
      return;
    }
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const nextUrl = URL.createObjectURL(file);
    objectUrlRef.current = nextUrl;
    setCoverFile(file);
    setCoverPreviewUrl(nextUrl);
    setClearCover(false);
    setError(null);
  };

  const handleRemoveCover = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setCoverFile(null);
    setCoverPreviewUrl(null);
    setClearCover(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Group name must be at least 2 characters.');
      return;
    }
    if (reason.trim().length < 2) {
      setError('Add a short description of what this group is for.');
      return;
    }
    if (accessMode === 'question' && joiningQuestion.trim().length < 5) {
      setError('Joining question must be at least 5 characters.');
      return;
    }

    setIsSaving(true);
    const res = await updateGroupDetails({
      groupId: group.id,
      currentUserId,
      name,
      reason,
      visibility,
      accessMode,
      joiningQuestion: accessMode === 'question' ? joiningQuestion : null,
      coverFile,
      clearCover,
    });
    setIsSaving(false);

    if (res.error) {
      setError(formatGroupError(res.error));
      return;
    }

    onSaved();
    onClose();
  };

  const modal = (
    <div
      className="fixed inset-0 z-[75] bg-black/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => {
        if (!isSaving) onClose();
      }}
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[90vh] flex flex-col bg-[#F2F2F5] rounded-t-[28px] sm:rounded-[28px] overflow-hidden text-neutral-900 shadow-2xl"
      >
        <div className="shrink-0 flex items-center justify-between px-4 py-3.5 border-b border-black/[0.06]">
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="text-[15px] text-neutral-600 px-1 cursor-pointer"
          >
            Cancel
          </button>
          <h2 className="text-[16px] font-semibold">Edit Group</h2>
          <button
            type="submit"
            disabled={isSaving}
            className="text-[15px] font-semibold text-[#007AFF] px-1 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
          >
            {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Save</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))]">
          {/* Cover Photo */}
          <div className="relative rounded-[20px] overflow-hidden bg-neutral-200/70 h-36 flex items-center justify-center">
            {coverPreviewUrl ? (
              <img
                src={coverPreviewUrl}
                alt="Group cover"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <Users className="w-9 h-9 text-neutral-400" />
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleCoverPick}
            />

            <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
              {coverPreviewUrl && (
                <button
                  type="button"
                  onClick={handleRemoveCover}
                  aria-label="Remove cover photo"
                  className="w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center backdrop-blur-md cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-9 px-3 rounded-full bg-black/60 text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 backdrop-blur-md cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{coverPreviewUrl ? 'Change' : 'Add photo'}</span>
              </button>
            </div>
          </div>

          {/* Name & Purpose */}
          <div className="space-y-2">
            <label className="block px-1 text-[12px] font-semibold uppercase tracking-[0.04em] text-neutral-500">
              Name
            </label>
            <input
              type="text"
              maxLength={50}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-[14px] ios-tile text-[15px] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25"
            />
          </div>

          <div className="space-y-2">
            <label className="block px-1 text-[12px] font-semibold uppercase tracking-[0.04em] text-neutral-500">
              Purpose
            </label>
            <textarea
              rows={2}
              maxLength={200}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-[14px] ios-tile text-[15px] resize-none focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25"
            />
          </div>

          {/* Visibility */}
          <div className="space-y-2">
            <span className="block px-1 text-[12px] font-semibold uppercase tracking-[0.04em] text-neutral-500">
              Visibility
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(['public', 'private'] as GroupVisibility[]).map((v) => {
                const active = visibility === v;
                const Icon = v === 'private' ? Lock : Globe;
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setVisibility(v)}
                    className={`h-11 rounded-[14px] inline-flex items-center justify-center gap-2 text-[14px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#007AFF] text-white'
                        : 'ios-tile text-neutral-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="capitalize">{v}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Joining Mode */}
          <div className="space-y-2">
            <span className="block px-1 text-[12px] font-semibold uppercase tracking-[0.04em] text-neutral-500">
              How people join
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(['open', 'request', 'question'] as GroupAccessMode[]).map((mode) => {
                const active = accessMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setAccessMode(mode)}
                    className={`h-10 rounded-[12px] text-[13.5px] font-medium capitalize transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#007AFF] text-white'
                        : 'ios-tile text-neutral-700'
                    }`}
                  >
                    {mode}
                  </button>
                );
              })}
            </div>

            {accessMode === 'question' && (
              <input
                type="text"
                maxLength={200}
                value={joiningQuestion}
                onChange={(e) => setJoiningQuestion(e.target.value)}
                placeholder="Ask newcomers a quick question…"
                className="w-full h-11 px-3.5 rounded-[14px] ios-tile text-[14px] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25"
              />
            )}
          </div>

          {error && (
            <p className="text-[13px] text-[#FF3B30] px-1 flex items-center gap-1.5">
              <X className="w-3.5 h-3.5 shrink-0" />
              <span>{error}</span>
            </p>
          )}
        </div>
      </form>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
};
