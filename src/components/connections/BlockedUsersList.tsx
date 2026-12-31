import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { TchatBlock } from '../../domains/connections/types';
import { getFeedInitials } from '../../domains/feed/validation';

interface BlockedUsersListProps {
  blocks: TchatBlock[];
  onUnblock: (targetUserId: string) => Promise<void>;
  isLoading: boolean;
}

export function BlockedUsersList({
  blocks,
  onUnblock,
  isLoading,
}: BlockedUsersListProps) {
  const [unblockingId, setUnblockingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleUnblock = async (blockedId: string) => {
    setUnblockingId(blockedId);
    setError(null);
    try {
      await onUnblock(blockedId);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to unblock user.';
      setError(msg);
    } finally {
      setUnblockingId(null);
    }
  };

  if (blocks.length === 0 && !isLoading) {
    return (
      <div
        id="blocked-empty"
        className="px-6 py-12 text-center rounded-[22px] ios-tile space-y-1.5"
      >
        <p className="text-[15px] font-semibold text-neutral-900">No blocked users</p>
        <p className="text-[13px] text-neutral-500 max-w-[260px] mx-auto leading-relaxed">
          People you block for privacy or safety will appear here.
        </p>
      </div>
    );
  }

  return (
    <div id="blocked-users-list" className="space-y-3">
      {error && (
        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-[16px] bg-rose-50 border border-rose-200/80 text-[13px] text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
        {blocks.map((block) => {
          const target = block.blocked_user;
          const targetId = block.blocked_id;
          const isBusy = unblockingId === targetId;

          return (
            <div
              key={block.id}
              id={`blocked-card-${block.id}`}
              className="px-4 py-3.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-[44px] h-[44px] rounded-[12px] bg-neutral-100 ring-[0.5px] ring-black/10 flex items-center justify-center text-neutral-400 overflow-hidden shrink-0">
                  {target?.avatar_url ? (
                    <img
                      src={target.avatar_url}
                      alt={target.display_name || target.username}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover grayscale opacity-60"
                    />
                  ) : (
                    <span className="text-[13px] font-semibold uppercase text-neutral-600">
                      {getFeedInitials(target?.display_name, target?.username)}
                    </span>
                  )}
                </div>

                <div className="min-w-0">
                  <div className="text-[15.5px] font-semibold text-neutral-900 truncate">
                    {target?.display_name || target?.username || 'Blocked User'}
                  </div>
                  <div className="text-[13px] text-neutral-500">
                    @{target?.username || 'user'}
                  </div>
                </div>
              </div>

              <button
                id={`btn-unblock-${targetId}`}
                type="button"
                disabled={isBusy}
                onClick={() => handleUnblock(targetId)}
                className="h-9 px-3.5 rounded-full bg-black/[0.06] hover:bg-black/[0.1] text-neutral-800 text-[13px] font-semibold transition-colors disabled:opacity-50 cursor-pointer shrink-0"
              >
                {isBusy ? 'Unblocking...' : 'Unblock'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
