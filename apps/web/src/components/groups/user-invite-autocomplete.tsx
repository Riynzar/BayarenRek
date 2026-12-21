'use client';

import { useQuery } from '@tanstack/react-query';
import {
  Check,
  Clock,
  Loader2,
  Search,
  Send,
  UserPlus,
  X,
} from '@/components/icons/pixel-icons';
import { useEffect, useRef, useState } from 'react';
import { apiFetch, getProtectedFileUrl, PaginatedResponse } from '@/lib/api';
import { getInitials } from '@/lib/format';

interface SearchedUserItem {
  id: string;
  name: string;
  username: string;
  avatarPath: string | null;
  email?: string;
}

// Avatar kandidat pengguna hasil pencarian lengkap dengan tanda teman
function CandidateAvatar({
  user,
  isFriend,
}: {
  user: SearchedUserItem;
  isFriend: boolean;
}) {
  const [imgBroken, setImgBroken] = useState(false);

  return (
    <div className="relative shrink-0">
      {user.avatarPath && !imgBroken ? (
        <img
          src={getProtectedFileUrl('avatars', user.id, user.avatarPath)}
          alt={user.name}
          onError={() => setImgBroken(true)}
          className="w-10 h-10 rounded-xl object-cover border-2 border-ink bg-sky"
        />
      ) : (
        <div
          className={`w-10 h-10 rounded-xl border-2 border-ink flex items-center justify-center text-xs font-extrabold text-ink ${
            isFriend ? 'bg-butter' : 'bg-sky'
          }`}
        >
          {getInitials(user.name)}
        </div>
      )}
      {isFriend ? (
        <span
          aria-hidden="true"
          title="Sudah berteman"
          className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-lime border-[1.5px] border-ink"
        />
      ) : null}
    </div>
  );
}

// Input autocomplete cari & undang pengguna ke grup
export function UserInviteAutocomplete({
  existingMemberIds,
  pendingInviteeIds,
  isPending,
  onAddByUserId,
  onInviteByIdentifier,
}: {
  existingMemberIds: Set<string>;
  pendingInviteeIds: Set<string>;
  isPending: boolean;
  onAddByUserId: (userId: string) => void;
  onInviteByIdentifier: (identifier: string) => void;
}) {
  const [inputValue, setInputValue] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeActionId, setActiveActionId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Debounce ketikan 250ms agar pencarian tidak spam ke API
  useEffect(() => {
    const trimmed = inputValue.trim();
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [inputValue]);

  useEffect(() => {
    if (!isPending) {
      setActiveActionId(null);
    }
  }, [isPending]);

  // Tutup daftar saran saat klik di luar atau tekan Escape
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const cleanDebounced = debouncedQuery.startsWith('@')
    ? debouncedQuery.slice(1).trim()
    : debouncedQuery;
  const shouldQuery = cleanDebounced.length >= 2;

  // Cari pengguna yang cocok di backend minimal 2 huruf
  const searchQuery = useQuery({
    queryKey: ['group-invite-user-search', cleanDebounced],
    enabled: shouldQuery,
    staleTime: 15_000,
    queryFn: () => {
      const sp = new URLSearchParams({
        q: cleanDebounced,
        page: '1',
        limit: '6',
      });
      return apiFetch<PaginatedResponse<SearchedUserItem>>(
        `/users/search?${sp.toString()}`,
      );
    },
  });

  const results = searchQuery.data?.data ?? [];
  const showDropdown = open && inputValue.trim().replace(/^@/, '').length >= 2;

  // Kirim undangan manual lewat username atau email saat submit
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed) return;
    onInviteByIdentifier(trimmed);
    setInputValue('');
    setDebouncedQuery('');
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            role="combobox"
            aria-expanded={showDropdown}
            aria-autocomplete="list"
            aria-controls="group-invite-user-results"
            aria-label="Cari pengguna berdasarkan nama, username, atau email"
            value={inputValue}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setInputValue(e.target.value);
              setOpen(true);
            }}
            placeholder="Cari nama, @username / email..."
            className="brutal-input py-2 pl-8 pr-7 text-xs w-full"
          />
          {inputValue ? (
            <button
              type="button"
              onClick={() => {
                setInputValue('');
                setDebouncedQuery('');
                setOpen(false);
              }}
              aria-label="Hapus ketikan pencarian"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-500 hover:text-ink"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
        <button
          type="submit"
          disabled={!inputValue.trim() || isPending}
          className="brutal-btn bg-butter px-3 py-2 text-xs text-ink shrink-0"
        >
          Undang
        </button>
      </form>

      {showDropdown ? (
        <div
          id="group-invite-user-results"
          role="listbox"
          aria-label="Hasil pencarian pengguna"
          className="mt-2 lg:absolute lg:left-0 lg:right-0 lg:top-full lg:z-30 rounded-2xl border-2 border-ink bg-white shadow-brutal overflow-hidden"
        >
          <div className="px-3 py-2 bg-canvas border-b-2 border-ink flex items-center justify-between gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-slate-600">
              Pengguna Mirip
            </span>
            {searchQuery.isFetching ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600">
                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                Mencari...
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-lg bg-sky border-[1.5px] border-ink text-[10px] font-extrabold text-ink">
                {results.length} HASIL
              </span>
            )}
          </div>

          <div className="max-h-64 overflow-y-auto p-2 space-y-1.5">
            {searchQuery.isLoading ? (
              <p className="py-5 text-center text-xs font-bold text-slate-500">
                Mencari pengguna...
              </p>
            ) : searchQuery.isError ? (
              <p className="py-4 text-center text-xs font-bold text-rose-600">
                Gagal memuat hasil pencarian. Kamu tetap bisa tekan Undang.
              </p>
            ) : results.length === 0 ? (
              <p className="py-5 px-2 text-center text-xs font-bold text-slate-500">
                Tidak ada pengguna mirip &ldquo;{cleanDebounced}&rdquo;.
              </p>
            ) : (
              results.map((person) => {
                const isMember = existingMemberIds.has(person.id);
                const isInvited = pendingInviteeIds.has(person.id);
                const isFriend = Boolean(person.email);
                const isBusyThis = isPending && activeActionId === person.id;

                return (
                  <div
                    key={person.id}
                    role="option"
                    aria-selected={false}
                    className="flex items-center justify-between gap-2 p-2 rounded-xl border-2 border-ink/15 hover:border-ink hover:bg-canvas bg-white transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <CandidateAvatar user={person} isFriend={isFriend} />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold text-ink truncate">
                          {person.name}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span className="text-[11px] font-bold text-slate-600 truncate">
                            @{person.username}
                          </span>
                          {isFriend ? (
                            <span className="px-1.5 py-0.2 rounded bg-lime/70 border border-ink text-[9px] font-extrabold text-ink">
                              TEMAN
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.2 rounded bg-butter/70 border border-ink text-[9px] font-extrabold text-ink">
                              VERIFIKASI
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {isMember ? (
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 border-[1.5px] border-ink text-[10px] font-extrabold text-slate-600 shrink-0">
                        <Check className="w-3 h-3" aria-hidden="true" />
                        Anggota
                      </span>
                    ) : isInvited ? (
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-butter/60 border-[1.5px] border-ink text-[10px] font-extrabold text-ink shrink-0">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        Menunggu
                      </span>
                    ) : isFriend ? (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          setActiveActionId(person.id);
                          onAddByUserId(person.id);
                          setInputValue('');
                          setDebouncedQuery('');
                          setOpen(false);
                        }}
                        aria-label={`Tambah teman ${person.name} (@${person.username})`}
                        className="brutal-btn bg-lime hover:bg-butter px-2.5 py-1.5 text-[11px] text-ink shrink-0"
                      >
                        <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isBusyThis ? '...' : 'Tambah'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          setActiveActionId(person.id);
                          onInviteByIdentifier(person.username);
                          setInputValue('');
                          setDebouncedQuery('');
                          setOpen(false);
                        }}
                        aria-label={`Undang ${person.name} (@${person.username})`}
                        className="brutal-btn bg-butter hover:bg-lime px-2.5 py-1.5 text-[11px] text-ink shrink-0"
                      >
                        <Send className="w-3 h-3" aria-hidden="true" />
                        <span>{isBusyThis ? '...' : 'Undang'}</span>
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
