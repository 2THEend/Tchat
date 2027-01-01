import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUp, BellOff, Loader2 } from 'lucide-react';

interface SendMessageButtonProps {
  id?: string;
  type?: 'button' | 'submit';
  disabled?: boolean;
  isBusy?: boolean;
  sizeClass?: string;
  onSend: () => void;
  onSendSilent: () => void;
}

export const SendMessageButton: React.FC<SendMessageButtonProps> = ({
  id,
  type = 'button',
  disabled = false,
  isBusy = false,
  sizeClass = 'w-9 h-9',
  onSend,
  onSendSilent,
}) => {
  const [menuPos, setMenuPos] = useState<{ bottom: number; right: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const didLongPressRef = useRef<boolean>(false);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearTimer();
  }, []);

  useEffect(() => {
    if (!menuPos) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuPos(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuPos]);

  const openMenu = () => {
    if (disabled || isBusy || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    setMenuPos({
      bottom: Math.max(68, window.innerHeight - rect.top + 10),
      right: Math.max(12, window.innerWidth - rect.right),
    });
    try {
      navigator.vibrate?.(12);
    } catch {
      // Ignore on unsupported devices
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || isBusy) return;
    if (e.button && e.button !== 0) return;
    didLongPressRef.current = false;
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      didLongPressRef.current = true;
      openMenu();
    }, 420);
  };

  const handlePointerEnd = () => {
    clearTimer();
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (didLongPressRef.current) {
      e.preventDefault();
      didLongPressRef.current = false;
      return;
    }
    if (type === 'button') {
      onSend();
    }
  };

  return (
    <>
      <button
        ref={btnRef}
        id={id}
        type={type}
        disabled={disabled}
        onClick={handleClick}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onPointerLeave={handlePointerEnd}
        onContextMenu={(e) => {
          if (disabled || isBusy) return;
          e.preventDefault();
          clearTimer();
          openMenu();
        }}
        title="Send (hold for quiet delivery)"
        aria-label="Send message (hold to send silently)"
        className={`${sizeClass} rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white flex items-center justify-center transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 shadow-sm active:scale-95 select-none`}
      >
        {isBusy ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <ArrowUp className="w-[19px] h-[19px] stroke-[2.35]" />
        )}
      </button>

      {menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[120]"
              onClick={(e) => {
                e.stopPropagation();
                setMenuPos(null);
              }}
            />
            <div
              role="menu"
              style={{ bottom: `${menuPos.bottom}px`, right: `${menuPos.right}px` }}
              onClick={(e) => e.stopPropagation()}
              className="fixed z-[121] w-52 rounded-2xl bg-white/95 backdrop-blur-xl ring-[0.5px] ring-black/[0.08] shadow-[0_14px_38px_rgba(0,0,0,0.18)] overflow-hidden animate-in fade-in zoom-in-95 duration-100"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuPos(null);
                  onSendSilent();
                }}
                className="w-full px-3.5 py-3 flex items-center gap-3 text-left hover:bg-black/[0.04] transition-colors cursor-pointer"
              >
                <span className="w-8 h-8 rounded-full bg-neutral-100 text-neutral-700 flex items-center justify-center shrink-0">
                  <BellOff className="w-4 h-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-semibold text-neutral-900 leading-tight">
                    Send silently
                  </span>
                  <span className="block text-[11.5px] text-neutral-500 mt-0.5 leading-tight">
                    Quiet delivery, no ping
                  </span>
                </span>
              </button>
            </div>
          </>,
          document.body
        )}
    </>
  );
};
