'use client';

import { Check, ChevronDown, Search, UserPlus, Users, X } from '@/components/icons/pixel-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getProtectedFileUrl } from '@/lib/api';
import { getInitials } from '@/lib/format';

export interface FriendPickerOption {
  id: string;
  user: {
    id: string;
    name: string;
    username: string;
    avatarPath: string | null;
  };
}

// Avatar mini teman dengan fallback inisial jika foto gagal muat
function FriendAvatar({
  user,
  size = 'md',
}: {
  user: FriendPickerOption['user'];
  size?: 'sm' | 'md';
}) {
  const [imgBroken, setImgBroken] = useState(false);
  const dim = size === 'sm' ? 'w-7 h-7 text-[10px]' : 'w-10 h-10 text-xs';

  return (
    <div className="relative shrink-0">
      {user.avatarPath && !imgBroken ? (
        <img
          src={getProtectedFileUrl('avatars', user.id, user.avatarPath)}
          alt={user.name}
          onError={() => setImgBroken(true)}
          className={`${dim} rounded-xl object-cover border-2 border-ink bg-butter`}
        />
      ) : (
        <div
          className={`${dim} rounded-xl bg-butter border-2 border-ink flex items-center justify-center font-extrabold text-ink`}
        >
          {getInitials(user.name)}
        </div>
      )}
      <span
        aria-hidden="true"
        className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-lime border-[1.5px] border-ink"
      />
    </div>
  );
}

// Dropdown pencarian cepat untuk memasukkan teman ke dalam grup
export function FriendPickerDropdown({
  friends,
  isPending,
  addingUserId,
  onAddFriend,
}: {
  friends: FriendPickerOption[];
  isPending: boolean;
  addingUserId: string | null;
  onAddFriend: (userId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedFriend = useMemo(
    () => friends.find((f) => f.user.id === selectedId) ?? null,
    [friends, selectedId],
  );

  // Clear selection automatically once that friend has joined the group.
  useEffect(() => {
    if (selectedId && !friends.some((f) => f.user.id === selectedId)) {
      setSelectedId('');
    }
  }, [friends, selectedId]);

  // Tutup dropdown saat klik di luar atau tekan tombol Escape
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
    window.requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  // Saring daftar teman berdasarkan nama atau username yang diketik
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/^@/, '');
    if (!q) return friends;
    return friends.filter(
      (f) =>
        f.user.name.toLowerCase().includes(q) ||
        f.user.username.toLowerCase().includes(q),
    );
  }, [friends, search]);

  return (
    <div ref={containerRef} className="relative space-y-2">
      <div className="flex items-stretch gap-2">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label="Pilih teman untuk ditambahkan ke grup"
          onClick={() => setOpen((prev) => !prev)}
          className={`flex-1 min-w-0 px-3 py-2 rounded-xl border-2 border-ink bg-white hover:bg-canvas shadow-brutal-sm flex items-center justify-between gap-2 text-left transition-colors ${
            open ? 'ring-2 ring-butter' : ''
          }`}
        >
          {selectedFriend ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <FriendAvatar user={selectedFriend.user} size="sm" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-ink truncate leading-tight">
                  {selectedFriend.user.name}
                </p>
                <p className="text-[11px] font-bold text-slate-600 truncate leading-tight">
                  @{selectedFriend.user.username}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-sky border-[1.5px] border-ink flex items-center justify-center shrink-0">
                <Users className="w-3.5 h-3.5 text-ink" aria-hidden="true" />
              </span>
              <span className="text-xs font-bold text-slate-700 truncate">
                Pilih dari teman ({friends.length})
              </span>
            </div>
          )}

          <ChevronDown
            className={`w-4 h-4 text-ink shrink-0 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {selectedFriend ? (
          <button
            type="button"
            disabled={isPending}
            onClick={() => onAddFriend(selectedFriend.user.id)}
            aria-label={`Tambahkan ${selectedFriend.user.name} ke grup`}
            className="brutal-btn bg-lime px-3 py-2 text-xs text-ink shrink-0"
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {open ? (
        <div
          role="listbox"
          aria-label="Daftar teman siap diajak masuk grup"
          className="mt-2 lg:absolute lg:left-0 lg:right-0 lg:top-full lg:z-30 rounded-2xl border-2 border-ink bg-white shadow-brutal overflow-hidden"
        >
          <div className="p-2.5 bg-canvas border-b-2 border-ink flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama atau @username..."
                aria-label="Cari teman di daftar"
                className="w-full pl-8 pr-7 py-1.5 text-xs font-semibold rounded-lg border-[1.5px] border-ink bg-white text-ink placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-butter"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Hapus pencarian teman"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-500 hover:text-ink"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <span className="px-2 py-1 rounded-lg bg-butter border-[1.5px] border-ink text-[10px] font-extrabold text-ink shrink-0">
              {filtered.length} TEMAN
            </span>
          </div>

          <div className="max-h-64 overflow-y-auto p-2 space-y-1.5">
            {filtered.length === 0 ? (
              <p className="py-5 text-center text-xs font-bold text-slate-500">
                Teman &ldquo;{search}&rdquo; tidak ditemukan.
              </p>
            ) : (
              filtered.map((f) => {
                const isSelected = selectedId === f.user.id;
                const isAddingThis = isPending && addingUserId === f.user.id;
                return (
                  <div
                    key={f.user.id}
                    role="option"
                    aria-selected={isSelected}
                    className={`flex items-center justify-between gap-2 p-2 rounded-xl border-2 transition-colors ${
                      isSelected
                        ? 'border-ink bg-butter/40'
                        : 'border-ink/15 hover:border-ink hover:bg-canvas bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(f.user.id)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <FriendAvatar user={f.user} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-extrabold text-ink truncate">
                            {f.user.name}
                          </p>
                          {isSelected ? (
                            <Check
                              className="w-3.5 h-3.5 text-ink shrink-0"
                              aria-hidden="true"
                            />
                          ) : null}
                        </div>
                        <p className="text-[11px] font-bold text-slate-600 truncate">
                          @{f.user.username}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => {
                        onAddFriend(f.user.id);
                        setOpen(false);
                        setSearch('');
                      }}
                      aria-label={`Tambah ${f.user.name} (@${f.user.username})`}
                      className="brutal-btn bg-lime hover:bg-butter px-2.5 py-1.5 text-[11px] text-ink shrink-0"
                    >
                      <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isAddingThis ? '...' : 'Tambah'}</span>
                    </button>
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
