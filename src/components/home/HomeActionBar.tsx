import React from 'react';
import { History, Archive, Search, Plus, X, Users } from 'lucide-react';

interface HomeActionBarProps {
  historyCount: number;
  archiveCount: number;
  onOpenHistory: () => void;
  onOpenArchive: () => void;
  onOpenFindPeople: () => void;
  onOpenConnections?: () => void;
  isSearching: boolean;
  onToggleSearch: () => void;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
}

export const HomeActionBar: React.FC<HomeActionBarProps> = ({
  historyCount,
  archiveCount,
  onOpenHistory,
  onOpenArchive,
  onOpenFindPeople,
  onOpenConnections,
  isSearching,
  onToggleSearch,
  searchQuery,
  onSearchQueryChange,
}) => {
  return (
    <div id="home-action-bar-container" className="space-y-2">
      {/* Primary Action Bar */}
      <div 
        id="home-action-bar"
        className="p-1.5 rounded-2xl bg-stone-900/70 border border-stone-800/80 flex items-center justify-between gap-2 shadow-sm"
      >
        {/* Left: History Button */}
        <button
          id="btn-home-action-history"
          type="button"
          onClick={onOpenHistory}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-stone-850 hover:bg-stone-800 text-stone-300 hover:text-stone-100 transition-colors text-xs font-medium cursor-pointer"
          title="Browse conversation history"
        >
          <History className="w-3.5 h-3.5 text-stone-400" />
          <span>History</span>
          <span className="px-1.5 py-0.2 rounded-full bg-stone-800/90 text-stone-400 text-[10px] font-mono">
            {historyCount}
          </span>
        </button>

        {/* Center: Search & Add Buttons */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            id="btn-home-action-search"
            type="button"
            onClick={onToggleSearch}
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              isSearching 
                ? 'bg-stone-700 text-white' 
                : 'bg-stone-800/90 hover:bg-stone-700/80 text-stone-300'
            }`}
            title="Search conversations & connections"
            aria-label="Search conversations and connections"
            aria-expanded={isSearching}
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            id="btn-home-action-add"
            type="button"
            onClick={onOpenFindPeople}
            className="w-9 h-9 rounded-xl bg-stone-100 hover:bg-white text-stone-950 flex items-center justify-center transition-colors shadow-sm cursor-pointer"
            title="Find new people"
            aria-label="Find new people to connect"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>

        {/* Right: Archive Button */}
        <button
          id="btn-home-action-archive"
          type="button"
          onClick={onOpenArchive}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-stone-850 hover:bg-stone-800 text-stone-300 hover:text-stone-100 transition-colors text-xs font-medium cursor-pointer"
          title="View archived conversations"
        >
          <Archive className="w-3.5 h-3.5 text-stone-400" />
          <span>Archive</span>
          <span className="px-1.5 py-0.2 rounded-full bg-stone-800/90 text-stone-400 text-[10px] font-mono">
            {archiveCount}
          </span>
        </button>
      </div>

      {/* Expandable Search Input */}
      {isSearching && (
        <div 
          id="home-search-panel"
          className="p-2.5 rounded-2xl bg-stone-900/90 border border-stone-800 flex items-center gap-2 animate-fade-in"
        >
          <Search className="w-4 h-4 text-stone-400 shrink-0 ml-1" />
          <input
            id="home-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Search today's conversations or connections..."
            autoFocus
            className="flex-1 bg-transparent text-xs text-stone-100 placeholder-stone-500 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchQueryChange('')}
              className="p-1 text-stone-500 hover:text-stone-300 transition-colors cursor-pointer"
              aria-label="Clear search query"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          {onOpenConnections && (
            <button
              type="button"
              onClick={onOpenConnections}
              className="text-[11px] font-medium text-stone-400 hover:text-stone-200 px-2 py-1 rounded-lg bg-stone-800 transition-colors shrink-0 cursor-pointer flex items-center gap-1"
            >
              <Users className="w-3 h-3" />
              <span>People</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
