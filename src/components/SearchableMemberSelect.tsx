import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import type { Member } from '../types/business';
import { filterMembersBySearch } from '../utils/treeLogic';

interface SearchableMemberSelectProps {
  id?: string;
  ariaLabel?: string;
  members: Member[];
  value: string;
  onChange: (memberId: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  selfMemberId?: string | null;
  allowEmpty?: boolean;
  emptyLabel?: string;
  required?: boolean;
  compact?: boolean;
  disabled?: boolean;
  showBvSummary?: boolean;
}

export function SearchableMemberSelect({
  id,
  ariaLabel = 'Select member',
  members,
  value,
  onChange,
  placeholder = 'Select member...',
  searchPlaceholder = 'Type any letter, name, ID, phone, or place...',
  selfMemberId = null,
  allowEmpty = false,
  emptyLabel = 'None / Independent Organization',
  required = false,
  compact = false,
  disabled = false,
  showBvSummary = true,
}: SearchableMemberSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedMember = useMemo(
    () => (value ? members.find((m) => m.id === value) ?? null : null),
    [members, value]
  );

  const filtered = useMemo(
    () => filterMembersBySearch(members, query, 80),
    [members, query]
  );

  useEffect(() => {
    if (open) {
      setQuery('');
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 20);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleSelect = (nextId: string) => {
    onChange(nextId);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {required && (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          value={value}
          onChange={() => undefined}
          required
          className="sr-only"
        />
      )}

      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`w-full text-left bg-white border rounded-lg flex items-center justify-between gap-2 transition-colors disabled:bg-slate-100 disabled:text-slate-500 ${
          open
            ? 'border-emerald-600 ring-2 ring-emerald-600/20'
            : 'border-slate-300 hover:border-slate-400'
        } ${compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm'}`}
      >
        <span className="min-w-0 flex-1 break-words leading-snug">
          {selectedMember ? (
            <>
              <span className="font-mono font-semibold text-emerald-700">
                {selectedMember.memberCode}
              </span>
              <span className="text-slate-400 mx-1.5">—</span>
              <span className="font-medium text-slate-900">
                {selectedMember.name}
                {selectedMember.id === selfMemberId ? ' (Self)' : ''}
              </span>
            </>
          ) : allowEmpty && value === '' ? (
            <span className="text-slate-700">{emptyLabel}</span>
          ) : (
            <span className="text-slate-400">{placeholder}</span>
          )}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
            open ? 'rotate-180 text-emerald-700' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={`Search ${ariaLabel}`}
          className="mt-1.5 w-full min-w-[260px] bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-50 relative sm:absolute sm:left-0 sm:right-0"
        >
          <div className="p-2 border-b border-slate-100 bg-slate-50">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filtered.length > 0) {
                    e.preventDefault();
                    handleSelect(filtered[0].id);
                  }
                }}
                placeholder={searchPlaceholder}
                aria-label="Filter members by letter, word, ID, phone, or place"
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="p-0.5 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-1 px-0.5">
              {query.trim()
                ? `${filtered.length} match${filtered.length === 1 ? '' : 'es'} for "${query.trim()}"`
                : `Showing ${filtered.length} of ${members.length} members — type any letter to filter`}
            </p>
          </div>

          <ul
            role="listbox"
            className="max-h-60 overflow-y-auto divide-y divide-slate-100"
          >
            {allowEmpty && !query.trim() && (
              <li>
                <button
                  type="button"
                  role="option"
                  aria-selected={value === ''}
                  onClick={() => handleSelect('')}
                  className={`w-full px-3 py-2.5 text-left text-xs flex items-center justify-between gap-2 hover:bg-emerald-50/70 transition-colors ${
                    value === '' ? 'bg-emerald-50 font-semibold text-emerald-900' : 'text-slate-700'
                  }`}
                >
                  <span>{emptyLabel}</span>
                  {value === '' && <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />}
                </button>
              </li>
            )}

            {filtered.length === 0 ? (
              <li className="px-3 py-5 text-center text-xs text-slate-500">
                No members match &ldquo;{query.trim()}&rdquo;.
              </li>
            ) : (
              filtered.map((m) => {
                const isSelected = m.id === value;
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleSelect(m.id)}
                      className={`w-full px-3 py-2.5 text-left hover:bg-emerald-50/70 transition-colors flex items-start justify-between gap-2 ${
                        isSelected ? 'bg-emerald-50' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs leading-snug break-words">
                          <span className="font-mono font-semibold text-emerald-700">
                            {m.memberCode}
                          </span>
                          <span className="text-slate-300 mx-1.5">—</span>
                          <span className="font-semibold text-slate-900">
                            {m.name}
                            {m.id === selfMemberId ? ' (Self)' : ''}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 break-words">
                          {m.mobile}
                          {m.place ? ` · ${m.place}` : ''}
                          {showBvSummary
                            ? ` · B1 ${m.branch1TotalBv.toLocaleString('en-IN')} / B2 ${m.branch2TotalBv.toLocaleString('en-IN')}`
                            : ''}
                        </p>
                      </div>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
