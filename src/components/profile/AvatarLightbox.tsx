import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface AvatarLightboxProps {
  src: string;
  alt: string;
  onClose: () => void;
}

export const AvatarLightbox: React.FC<AvatarLightboxProps> = ({
  src,
  alt,
  onClose,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      id="avatar-lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${alt} profile photo`}
      onClick={onClose}
      className="fixed inset-0 z-[80] bg-black/96 backdrop-blur-md flex items-center justify-center p-0 sm:p-6 animate-in fade-in duration-150"
    >
      <button
        id="btn-close-avatar-lightbox"
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        aria-label="Close photo"
        className="absolute top-[max(0.75rem,env(safe-area-inset-top,0px))] right-4 z-10 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center transition-colors cursor-pointer"
      >
        <X className="w-5 h-5 stroke-[2]" />
      </button>

      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        draggable={false}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => e.stopPropagation()}
        className="w-full h-auto max-w-[100vw] max-h-[92dvh] sm:max-w-[84vw] sm:max-h-[88vh] sm:rounded-[24px] object-contain shadow-[0_24px_80px_rgba(0,0,0,0.55)] select-none"
      />
    </div>
  );
};
