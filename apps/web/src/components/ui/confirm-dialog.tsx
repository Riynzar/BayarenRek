'use client';

import { AlertTriangle, X } from '@/components/icons/pixel-icons';
import { useEffect, useId, useRef } from 'react';
import { OyenMascot } from '@/components/mascot/oyen-mascot';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  isPending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

// Dialog konfirmasi aksi penting dengan focus trap dan tombol aman
/**
 * Accessible Neo-Brutalist confirmation dialog following WAI-ARIA APG alertdialog
 * and NN/g destructive-action best practices:
 * - Safe default focus on the Cancel button (prevents accidental Enter deletion)
 * - Focus trap + Escape key dismissal + focus restoration on close
 * - Explicit verb-noun destructive button visually separated from Cancel
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Batal',
  variant = 'danger',
  isPending = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Kunci scroll body, atur fokus awal ke Batal, dan tangkap Escape/Tab
  useEffect(() => {
    if (!open) {
      return;
    }

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Default focus on safe Cancel action, never the destructive action.
    const focusTimer = window.setTimeout(() => {
      cancelBtnRef.current?.focus();
    }, 10);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPending) {
        e.preventDefault();
        onCancel();
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus?.();
    };
  }, [open, isPending, onCancel]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isPending) {
          onCancel();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="brutal-card w-full max-w-md bg-white p-6 space-y-5 relative"
      >
        <button
          type="button"
          disabled={isPending}
          onClick={onCancel}
          aria-label="Tutup dialog konfirmasi"
          className="absolute right-4 top-4 p-1.5 rounded-lg border-2 border-ink bg-white hover:bg-slate-100 disabled:opacity-50"
        >
          <X className="w-4 h-4 text-ink" aria-hidden="true" />
        </button>

        <div className="flex items-start gap-4 pr-6">
          <div className="shrink-0">
            <OyenMascot
              mood={variant === 'primary' ? 'curious' : 'shocked'}
              size={64}
              interactive={false}
            />
          </div>
          <div className="space-y-1.5 min-w-0">
            <div
              className={`inline-flex items-center gap-1.5 text-xs font-extrabold border-[1.5px] border-ink rounded-full px-2.5 py-0.5 ${
                variant === 'primary'
                  ? 'text-ink bg-butter'
                  : 'text-red-700 bg-rose-100'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              Konfirmasi Tindakan
            </div>
            <h2 id={titleId} className="text-lg font-extrabold text-ink">
              {title}
            </h2>
            <p id={descId} className="text-sm text-slate-600 leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t-2 border-dashed border-slate-200">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={isPending}
            onClick={onCancel}
            className="brutal-btn bg-white px-4 py-2 text-sm text-ink"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={onConfirm}
            className={`brutal-btn px-4 py-2 text-sm ${
              variant === 'primary'
                ? 'bg-butter text-ink'
                : 'bg-red-600 hover:bg-red-700 text-white'
            }`}
          >
            {isPending ? 'Memproses...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
