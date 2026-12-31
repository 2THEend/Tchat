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
      className="fixed inset-0 z-[80] bg-[#1C1C1E]/92 backdrop-blur-md flex items-center justify-center p-5 animate-in fade-in duration-150"
    >
      <button
        id="btn-close-avatar-lightbox"
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        aria-label="Close photo"
        className="absolute top-[max(1rem,env(safe-area-inset-top,0px))] right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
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
        className="max-w-full max-h-[82vh] rounded-[24px] object-contain shadow-[0_24px_80px_rgba(0,0,0,0.55)] select-none"
      />
    </div>
  );
};
