import { useState, useEffect } from 'react';
import { Search, Check, Clock, UserCheck, ShieldOff, Loader2, X } from 'lucide-react';
import { TchatProfileSummary } from '../../domains/connections/types';
import { searchPeople } from '../../domains/connections/connectionsService';
import { RequestModal } from './RequestModal';
import { getFeedInitials } from '../../domains/feed/validation';

interface FindPeopleProps {
  currentUserId: string;
  onSendRequest: (recipientId: string, context: string) => Promise<void>;
  isSendingRequest: boolean;
  onOpenProfile?: (userId: string) => void;
}

export function FindPeople({
  currentUserId,
  onSendRequest,
  isSendingRequest,
  onOpenProfile,
}: FindPeopleProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TchatProfileSummary[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [selectedRecipient, setSelectedRecipient] = useState<TchatProfileSummary | null>(null);

  useEffect(() => {
    const cleanQuery = query.trim().replace(/^@/, '');
    if (cleanQuery.length === 0) {
      setResults([]);
      setHasSearched(false);
      setSearchError(null);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const res = await searchPeople(cleanQuery, currentUserId);
        if (res.error) {
          setSearchError(res.error);
          setResults([]);
        } else {
          setResults(res.data);
        }
        setHasSearched(true);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to search.';
        setSearchError(msg);
      } finally {
        setIsSearching(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [query, currentUserId]);

  const handleSendSuccess = async (context: string) => {
    if (!selectedRecipient) return;
    await onSendRequest(selectedRecipient.id, context);
    setResults((prev) =>
      prev.map((p) =>
        p.id === selectedRecipient.id ? { ...p, relationship_status: 'request_sent' } : p
      )
    );
    setSelectedRecipient(null);
  };

  return (
    <div id="find-people-view" className="space-y-3.5">
      {/* Frosted Liquid Glass Search Pill (matches More & Connections) */}
      <div className="relative flex items-center gap-2.5 h-12 px-4 rounded-full ios-glass">
        <Search className="w-[18px] h-[18px] text-neutral-500 shrink-0 stroke-[2]" />
        <input
          id="input-search-people"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name or @username"
          aria-label="Search people by name or username"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          className="flex-1 bg-transparent text-[15px] text-neutral-900 placeholder:text-neutral-500 focus:outline-none min-w-0"
        />
        {isSearching ? (
          <Loader2 className="w-4 h-4 text-neutral-500 animate-spin shrink-0" />
        ) : query ? (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="w-6 h-6 rounded-full flex items-center justify-center text-neutral-500 hover:text-neutral-900 hover:bg-black/[0.06] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : null}
      </div>

      {searchError && (
        <div className="px-3.5 py-2.5 rounded-[16px] bg-rose-50 border border-rose-200/80 text-[13px] text-rose-700">
          {searchError}
        </div>
      )}

      {/* Results List */}
      {results.length > 0 && (
        <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
          {results.map((person) => {
            const status = person.relationship_status || 'none';
            const name = person.display_name || person.username;

            return (
              <div
                key={person.id}
                id={`person-card-${person.username}`}
                className="px-3.5 py-3 min-h-[72px] flex items-center justify-between gap-2.5"
              >
                <button
                  type="button"
                  onClick={() => onOpenProfile?.(person.id)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer active:opacity-75 transition-opacity"
                  title={`View ${name}'s profile`}
                >
                  <div className="w-[44px] h-[44px] rounded-[12px] bg-neutral-100 ring-[0.5px] ring-black/10 flex items-center justify-center text-neutral-600 overflow-hidden shrink-0">
                    {person.avatar_url ? (
                      <img
                        src={person.avatar_url}
                        alt={name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[13px] font-semibold uppercase">
                        {getFeedInitials(person.display_name, person.username)}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="text-[15.5px] font-semibold tracking-[-0.015em] text-neutral-900 truncate leading-snug">
                      {name}
                    </div>
                    <div className="text-[13px] text-neutral-500 truncate leading-snug">
                      @{person.username}
                    </div>
                    {person.bio && (
                      <p className="text-[12.5px] text-neutral-400 truncate mt-0.5 leading-snug">
                        {person.bio}
                      </p>
                    )}
                  </div>
                </button>

                {/* Compact Relationship Action / Status */}
                <div className="shrink-0">
                  {status === 'connected' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[12px] font-medium">
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Connected</span>
                    </span>
                  )}

                  {status === 'request_sent' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/[0.05] text-neutral-600 text-[12px] font-medium">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Requested</span>
                    </span>
                  )}

                  {status === 'request_received' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-50 text-orange-700 text-[12px] font-medium">
                      <Check className="w-3.5 h-3.5" />
                      <span>Incoming</span>
                    </span>
                  )}

                  {status === 'blocked' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-[#FF3B30] text-[12px] font-medium">
                      <ShieldOff className="w-3.5 h-3.5" />
                      <span>Blocked</span>
                    </span>
                  )}

                  {status === 'none' && person.allow_connection_requests === false && (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-black/[0.05] text-neutral-500 text-[12px] font-medium">
                      Requests off
                    </span>
                  )}

                  {status === 'none' && person.allow_connection_requests !== false && (
                    <button
                      id={`btn-connect-${person.username}`}
                      type="button"
                      onClick={() => setSelectedRecipient(person)}
                      className="h-8 px-3.5 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[13px] font-semibold transition-colors cursor-pointer active:scale-95"
                    >
                      Connect
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {hasSearched && results.length === 0 && !isSearching && (
        <div className="px-6 py-10 text-center rounded-[22px] ios-tile space-y-1">
          <p className="text-[15px] font-semibold text-neutral-900">No matches</p>
          <p className="text-[13px] text-neutral-500">
            No profiles found for &ldquo;{query}&rdquo;.
          </p>
        </div>
      )}

      {!hasSearched && query.trim().length === 0 && (
        <div className="px-6 py-14 text-center space-y-1">
          <p className="text-[14px] text-neutral-500">
            Find people by name or @username. Requests include a short note.
          </p>
        </div>
      )}

      {/* Context Note Sheet */}
      {selectedRecipient && (
        <RequestModal
          recipient={selectedRecipient}
          isOpen={true}
          onClose={() => setSelectedRecipient(null)}
          onSend={handleSendSuccess}
          isSending={isSendingRequest}
        />
      )}
    </div>
  );
}
