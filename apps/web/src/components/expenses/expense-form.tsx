'use client';

import { useMutation } from '@tanstack/react-query';
import { Camera, ImagePlus, Plus, Trash2, X } from '@/components/icons/pixel-icons';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ApiError, apiFetch } from '@/lib/api';
import { formatRupiah } from '@/lib/format';
import { prepareReceiptImageFile } from '@/lib/receipt-image';
import { scrollToFormAndFocus, smoothScrollToElement } from '@/lib/scroll';

export interface EventMemberOption {
  userId: string;
  user: {
    id: string;
    name: string;
    username: string;
  };
}

export interface ExpenseFormItemRow {
  name: string;
  quantity: number;
  price: number;
  assignedUserIds: string[];
}

export interface EditableExpenseData {
  id: string;
  title: string;
  category: 'FOOD' | 'TRANSPORT' | 'LODGING' | 'SHOPPING' | 'OTHER';
  paidById: string;
  splitType: 'EQUAL' | 'ITEMIZED';
  subtotalAmount: number;
  taxAndServiceAmount: number;
  discountAmount: number;
  shares: Array<{ userId: string }>;
  items: ExpenseFormItemRow[];
}

// Pilihan kategori pengeluaran yang tampil di dropdown
const CATEGORIES = [
  { value: 'FOOD', label: 'Makanan & Minuman' },
  { value: 'TRANSPORT', label: 'Transportasi' },
  { value: 'LODGING', label: 'Penginapan' },
  { value: 'SHOPPING', label: 'Belanja' },
  { value: 'OTHER', label: 'Lainnya' },
] as const;

// Form tambah & edit pengeluaran (bagi rata atau per item)
export function ExpenseForm({
  eventId,
  members,
  defaultPaidById,
  editingExpense,
  initialScanData,
  onSuccess,
  onCancel,
  scanButtonSlot,
}: {
  eventId: string;
  members: EventMemberOption[];
  defaultPaidById: string;
  editingExpense?: EditableExpenseData | null;
  initialScanData?: {
    items: Array<{ name: string; quantity: number; price: number }>;
    totalAmount?: number;
  } | null;
  onSuccess: () => void;
  onCancel: () => void;
  scanButtonSlot?: React.ReactNode;
}) {
  const allMemberIds = members.map((m) => m.userId);

  const [title, setTitle] = useState(editingExpense?.title ?? '');
  const [category, setCategory] = useState<
    'FOOD' | 'TRANSPORT' | 'LODGING' | 'SHOPPING' | 'OTHER'
  >(editingExpense?.category ?? 'FOOD');
  const [paidById, setPaidById] = useState(
    editingExpense?.paidById ?? defaultPaidById,
  );
  const [splitType, setSplitType] = useState<'EQUAL' | 'ITEMIZED'>(
    initialScanData && initialScanData.items.length > 0
      ? 'ITEMIZED'
      : editingExpense?.splitType ?? 'EQUAL',
  );
  const [subtotalAmount, setSubtotalAmount] = useState<string>(
    editingExpense ? String(editingExpense.subtotalAmount) : '',
  );
  const [taxAndServiceAmount, setTaxAndServiceAmount] = useState<string>(
    String(editingExpense?.taxAndServiceAmount ?? 0),
  );
  const [discountAmount, setDiscountAmount] = useState<string>(
    String(editingExpense?.discountAmount ?? 0),
  );
  const [participantIds, setParticipantIds] = useState<string[]>(
    editingExpense?.shares.map((s) => s.userId) ?? allMemberIds,
  );
  const [items, setItems] = useState<ExpenseFormItemRow[]>(() => {
    if (initialScanData && initialScanData.items.length > 0) {
      return initialScanData.items.map((it) => ({
        name: it.name,
        quantity: it.quantity,
        price: it.price,
        assignedUserIds: allMemberIds,
      }));
    }
    if (editingExpense && editingExpense.items.length > 0) {
      return editingExpense.items.map((it) => ({
        name: it.name,
        quantity: it.quantity,
        price: it.price,
        assignedUserIds: it.assignedUserIds,
      }));
    }
    return [
      {
        name: '',
        quantity: 1,
        price: 0,
        assignedUserIds: allMemberIds,
      },
    ];
  });
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);
  const [isPreparingReceipt, setIsPreparingReceipt] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const formTopRef = useRef<HTMLFormElement>(null);
  const receiptInputRef = useRef<HTMLInputElement>(null);
  const receiptCameraInputRef = useRef<HTMLInputElement>(null);

  // Buat dan bersihkan URL pratinjau foto nota di browser
  useEffect(() => {
    if (!receiptFile) {
      setReceiptPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(receiptFile);
    setReceiptPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [receiptFile]);

  // Kompresi foto struk yang dipilih dari galeri atau kamera
  const handleReceiptSelected = async (
    rawFile: File | null,
    inputEl: HTMLInputElement,
  ) => {
    if (!rawFile) {
      setReceiptFile(null);
      return;
    }
    setIsPreparingReceipt(true);
    try {
      const prepared = await prepareReceiptImageFile(rawFile);
      setReceiptFile(prepared);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Foto nota gagal diproses. Coba pilih atau foto ulang ya.',
      );
      inputEl.value = '';
    } finally {
      setIsPreparingReceipt(false);
    }
  };

  // Tampilkan pesan validasi lalu scroll ke atas form
  const reportValidationError = (msg: string) => {
    setValidationError(msg);
    window.requestAnimationFrame(() => {
      smoothScrollToElement(formTopRef.current, 96);
    });
  };

  // Hitung estimasi subtotal, pajak, diskon, dan total akhir
  const computedSubtotal =
    splitType === 'EQUAL'
      ? Math.max(0, Math.round(Number(subtotalAmount) || 0))
      : items.reduce(
          (sum, it) =>
            sum + Math.max(0, Math.round(it.quantity) * Math.round(it.price)),
          0,
        );
  const taxNum = Math.max(0, Math.round(Number(taxAndServiceAmount) || 0));
  const discountNum = Math.max(0, Math.round(Number(discountAmount) || 0));
  const previewTotal = computedSubtotal + taxNum - discountNum;

  // Tambah atau hapus anggota yang ikut patungan bagi rata
  const toggleParticipant = (uid: string) => {
    setParticipantIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid],
    );
  };

  // Atur siapa saja yang menanggung satu baris item tertentu
  const toggleItemAssignee = (rowIdx: number, uid: string) => {
    setItems((prev) =>
      prev.map((row, idx) => {
        if (idx !== rowIdx) return row;
        const exists = row.assignedUserIds.includes(uid);
        return {
          ...row,
          assignedUserIds: exists
            ? row.assignedUserIds.filter((id) => id !== uid)
            : [...row.assignedUserIds, uid],
        };
      }),
    );
  };

  // Kirim data pengeluaran dan foto nota ke backend (create/update)
  const submitMutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('category', category);
      formData.append('paidById', paidById);
      formData.append('splitType', splitType);
      formData.append('taxAndServiceAmount', String(taxNum));
      formData.append('discountAmount', String(discountNum));

      if (splitType === 'EQUAL') {
        formData.append('subtotalAmount', String(computedSubtotal));
        formData.append('participantIds', JSON.stringify(participantIds));
      } else {
        formData.append('items', JSON.stringify(items));
      }

      if (receiptFile) {
        formData.append('receipt', receiptFile);
      }

      if (editingExpense) {
        return apiFetch(`/expenses/${editingExpense.id}`, {
          method: 'PATCH',
          body: formData,
        });
      }
      return apiFetch(`/events/${eventId}/expenses`, {
        method: 'POST',
        body: formData,
      });
    },
    onSuccess: () => {
      toast.success(
        editingExpense
          ? 'Pengeluaran berhasil diperbarui.'
          : 'Pengeluaran tercatat! Saldo langsung dihitung ulang.',
      );
      onSuccess();
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal menyimpan pengeluaran.',
      );
    },
  });

  // Validasi seluruh input form sebelum dikirim ke server
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (title.trim().length < 2) {
      reportValidationError('Judul pengeluaran minimal 2 karakter.');
      return;
    }
    if (discountNum > computedSubtotal + taxNum) {
      reportValidationError('Diskon tidak boleh melebihi subtotal + pajak & servis.');
      return;
    }
    if (splitType === 'EQUAL') {
      if (computedSubtotal <= 0) {
        reportValidationError('Subtotal harus lebih dari Rp0.');
        return;
      }
      if (participantIds.length === 0) {
        reportValidationError('Pilih minimal satu anggota untuk bagi rata.');
        return;
      }
    } else {
      if (items.length === 0) {
        reportValidationError('Tambahkan minimal satu item.');
        return;
      }
      for (const item of items) {
        if (!item.name.trim()) {
          reportValidationError('Semua item wajib memiliki nama.');
          return;
        }
        if (item.quantity < 1) {
          reportValidationError(`Jumlah item "${item.name}" minimal 1.`);
          return;
        }
        if (item.assignedUserIds.length === 0) {
          reportValidationError(
            `Pilih minimal satu penerima untuk item "${item.name}".`,
          );
          return;
        }
      }
    }

    submitMutation.mutate();
  };

  return (
    <form
      ref={formTopRef}
      onSubmit={handleSubmit}
      className="brutal-card p-5 sm:p-6 bg-white space-y-5 scroll-mt-24"
      noValidate
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-extrabold text-ink">
          {editingExpense ? 'Edit Pengeluaran' : 'Catat Pengeluaran Baru'}
        </h3>
        <div className="flex items-center gap-2">
          {scanButtonSlot}
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup form pengeluaran"
            className="p-1.5 rounded-lg border-2 border-ink bg-white hover:bg-slate-100"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {validationError ? (
        <div
          role="alert"
          className="p-3 rounded-xl border-2 border-ink bg-rose-100 text-xs font-bold text-ink"
        >
          {validationError}
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2 space-y-1">
          <label htmlFor="exp-title" className="text-xs font-bold text-ink">
            Judul Pengeluaran
          </label>
          <input
            id="exp-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Misal: Ayam Penyet + Es Teh"
            className="brutal-input py-2 text-sm"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="exp-cat" className="text-xs font-bold text-ink">
            Kategori
          </label>
          <select
            id="exp-cat"
            value={category}
            onChange={(e) =>
              setCategory(e.target.value as EditableExpenseData['category'])
            }
            className="brutal-input py-2 text-sm font-semibold"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label htmlFor="exp-payer" className="text-xs font-bold text-ink">
            Yang Nalangi (Pembayar)
          </label>
          <select
            id="exp-payer"
            value={paidById}
            onChange={(e) => setPaidById(e.target.value)}
            className="brutal-input py-2 text-sm font-semibold"
          >
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.user.name} (@{m.user.username})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <span className="block text-xs font-bold text-ink">Cara Bagi</span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={splitType === 'EQUAL'}
              onClick={() => setSplitType('EQUAL')}
              className={`brutal-btn py-2 text-xs ${
                splitType === 'EQUAL' ? 'bg-butter text-ink' : 'bg-white text-slate-700'
              }`}
            >
              Bagi Rata (EQUAL)
            </button>
            <button
              type="button"
              aria-pressed={splitType === 'ITEMIZED'}
              onClick={() => setSplitType('ITEMIZED')}
              className={`brutal-btn py-2 text-xs ${
                splitType === 'ITEMIZED' ? 'bg-butter text-ink' : 'bg-white text-slate-700'
              }`}
            >
              Per Item (ITEMIZED)
            </button>
          </div>
        </div>
      </div>

      {splitType === 'EQUAL' ? (
        <div className="space-y-4 p-4 rounded-xl border-2 border-ink bg-canvas">
          <div className="space-y-1">
            <label htmlFor="exp-subtotal" className="text-xs font-bold text-ink">
              Subtotal (Rp)
            </label>
            <input
              id="exp-subtotal"
              type="number"
              min={0}
              step={1}
              value={subtotalAmount}
              onChange={(e) => setSubtotalAmount(e.target.value)}
              placeholder="30000"
              className="brutal-input py-2 text-sm rupiah"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-bold text-ink">
              Ikut Patungan ({participantIds.length} orang)
            </span>
            <div className="flex flex-wrap gap-2">
              {members.map((m) => {
                const selected = participantIds.includes(m.userId);
                return (
                  <button
                    key={m.userId}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleParticipant(m.userId)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border-2 border-ink transition-colors ${
                      selected
                        ? 'bg-lime text-ink shadow-brutal-sm'
                        : 'bg-white text-slate-500'
                    }`}
                  >
                    {m.user.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3 p-4 rounded-xl border-2 border-ink bg-canvas">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wide text-ink">
              Daftar Item
            </span>
            <button
              type="button"
              onClick={() => {
                const nextIdx = items.length;
                setItems((prev) => [
                  ...prev,
                  { name: '', quantity: 1, price: 0, assignedUserIds: allMemberIds },
                ]);
                scrollToFormAndFocus(
                  () => document.getElementById(`item-name-${nextIdx}`),
                  `item-name-${nextIdx}`,
                  140,
                );
              }}
              className="brutal-btn bg-white px-3 py-1 text-xs text-ink"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Tambah Item
            </button>
          </div>

          <div className="space-y-3">
            {items.map((row, idx) => (
              <div
                key={idx}
                className="p-3 rounded-xl border-2 border-ink bg-white space-y-2.5"
              >
                <div className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-12 sm:col-span-5 space-y-1">
                    <label
                      htmlFor={`item-name-${idx}`}
                      className="text-[11px] font-bold"
                    >
                      Nama Item
                    </label>
                    <input
                      id={`item-name-${idx}`}
                      value={row.name}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, name: e.target.value } : r,
                          ),
                        )
                      }
                      placeholder="Es Kopi Susu"
                      className="brutal-input py-1.5 text-xs"
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2 space-y-1">
                    <label
                      htmlFor={`item-qty-${idx}`}
                      className="text-[11px] font-bold"
                    >
                      Qty
                    </label>
                    <input
                      id={`item-qty-${idx}`}
                      type="number"
                      min={1}
                      step={1}
                      value={row.quantity}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? { ...r, quantity: Math.max(1, Number(e.target.value) || 1) }
                              : r,
                          ),
                        )
                      }
                      className="brutal-input py-1.5 text-xs rupiah"
                    />
                  </div>
                  <div className="col-span-6 sm:col-span-4 space-y-1">
                    <label
                      htmlFor={`item-price-${idx}`}
                      className="text-[11px] font-bold"
                    >
                      Harga Satuan (Rp)
                    </label>
                    <input
                      id={`item-price-${idx}`}
                      type="number"
                      min={0}
                      step={1}
                      value={row.price}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? { ...r, price: Math.max(0, Number(e.target.value) || 0) }
                              : r,
                          ),
                        )
                      }
                      className="brutal-input py-1.5 text-xs rupiah"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      disabled={items.length <= 1}
                      onClick={() =>
                        setItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`Hapus item ${idx + 1}`}
                      className="p-2 rounded-lg border-[1.5px] border-ink bg-white hover:bg-coral disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">
                    Ditanggung oleh:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {members.map((m) => {
                      const active = row.assignedUserIds.includes(m.userId);
                      return (
                        <button
                          key={m.userId}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleItemAssignee(idx, m.userId)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border-[1.5px] border-ink ${
                            active ? 'bg-sky text-ink' : 'bg-slate-50 text-slate-500'
                          }`}
                        >
                          {m.user.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tax, Discount & Receipt Upload */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="space-y-1">
          <label htmlFor="exp-tax" className="text-xs font-bold text-ink">
            Pajak &amp; Servis (Rp)
          </label>
          <input
            id="exp-tax"
            type="number"
            min={0}
            step={1}
            value={taxAndServiceAmount}
            onChange={(e) => setTaxAndServiceAmount(e.target.value)}
            className="brutal-input py-2 text-sm rupiah"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="exp-discount" className="text-xs font-bold text-ink">
            Diskon (Rp)
          </label>
          <input
            id="exp-discount"
            type="number"
            min={0}
            step={1}
            value={discountAmount}
            onChange={(e) => setDiscountAmount(e.target.value)}
            className="brutal-input py-2 text-sm rupiah"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="exp-receipt" className="text-xs font-bold text-ink">
            Foto Nota / Struk (Opsional)
          </label>
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="exp-receipt-camera"
              aria-label="Buka kamera untuk foto nota"
              title="Buka Kamera"
              className="md:hidden brutal-btn bg-butter px-2.5 py-2 text-xs text-ink cursor-pointer shrink-0"
            >
              <Camera className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Kamera</span>
            </label>
            <label
              htmlFor="exp-receipt"
              className="brutal-input py-2 text-xs flex items-center gap-2 cursor-pointer truncate flex-1"
            >
              <ImagePlus className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {isPreparingReceipt
                  ? 'Memproses foto...'
                  : receiptFile
                    ? receiptFile.name
                    : 'Pilih JPG / PNG / WEBP'}
              </span>
            </label>
            {receiptFile ? (
              <button
                type="button"
                onClick={() => {
                  setReceiptFile(null);
                  if (receiptInputRef.current) {
                    receiptInputRef.current.value = '';
                  }
                  if (receiptCameraInputRef.current) {
                    receiptCameraInputRef.current.value = '';
                  }
                }}
                aria-label="Hapus foto struk terpilih"
                title="Hapus file"
                className="p-2 rounded-xl border-2 border-ink bg-white hover:bg-red-600 hover:text-white transition-colors shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
          {receiptPreviewUrl ? (
            <div className="flex items-center gap-2 p-2 rounded-xl border-[1.5px] border-ink bg-canvas">
              <img
                src={receiptPreviewUrl}
                alt="Pratinjau foto nota"
                className="w-10 h-10 rounded-lg object-cover border border-ink shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-extrabold text-ink truncate">
                  {receiptFile?.name}
                </p>
                <p className="text-[10px] font-semibold text-slate-600">
                  {receiptFile
                    ? `${Math.max(1, Math.round(receiptFile.size / 1024))} KB siap dilampirkan`
                    : ''}
                </p>
              </div>
            </div>
          ) : null}
          <input
            ref={receiptCameraInputRef}
            id="exp-receipt-camera"
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) =>
              void handleReceiptSelected(e.target.files?.[0] ?? null, e.target)
            }
          />
          <input
            ref={receiptInputRef}
            id="exp-receipt"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) =>
              void handleReceiptSelected(e.target.files?.[0] ?? null, e.target)
            }
          />
        </div>
      </div>

      {/* Live Preview Bar */}
      <div className="p-4 rounded-xl border-2 border-ink bg-butter/40 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs font-bold text-slate-700 space-y-0.5">
          <p className="rupiah">
            Subtotal: {formatRupiah(computedSubtotal)} + Pajak:{' '}
            {formatRupiah(taxNum)} - Diskon: {formatRupiah(discountNum)}
          </p>
          <p className="text-slate-600">
            Total akhir dihitung ulang oleh server supaya pas per rupiah.
          </p>
        </div>
        <div className="text-right">
          <span className="text-[11px] font-bold uppercase text-slate-600 block">
            Estimasi Total
          </span>
          <span className="text-xl font-extrabold text-ink rupiah">
            {formatRupiah(Math.max(0, previewTotal))}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={submitMutation.isPending || isPreparingReceipt}
          className="brutal-btn bg-lime px-5 py-2.5 text-sm text-ink"
        >
          {submitMutation.isPending
            ? 'Menyimpan...'
            : editingExpense
              ? 'Simpan Perubahan'
              : 'Simpan Pengeluaran'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="brutal-btn bg-white px-4 py-2.5 text-sm text-ink"
        >
          Batal
        </button>
      </div>
    </form>
  );
}
