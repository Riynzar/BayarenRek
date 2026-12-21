import { BadRequestException } from '@nestjs/common';

export interface PendingSettlementRef {
  fromUserId: string;
  toUserId: string;
  amount: number;
}

// Hitung batas maksimal nominal bayar dengan menyisihkan settlement pending
/**
 * Computes the maximum Rupiah amount `fromUserId` can currently settle toward
 * `toUserId` inside an event while reserving all PENDING_CONFIRMATION amounts.
 * Why: Reserving pending settlements prevents submitting overlapping transfers
 * or offsets that would over-settle once confirmed.
 */
export function computeMaxPayableAmount(
  netByUser: Map<string, number>,
  pendingSettlements: PendingSettlementRef[],
  fromUserId: string,
  toUserId: string,
): number {
  const fromNet = netByUser.get(fromUserId) ?? 0;
  const toNet = netByUser.get(toUserId) ?? 0;

  if (fromNet >= 0 || toNet <= 0) {
    return 0;
  }

  let pendingOut = 0;
  let pendingIn = 0;
  for (const p of pendingSettlements) {
    if (p.fromUserId === fromUserId) {
      pendingOut += p.amount;
    }
    if (p.toUserId === toUserId) {
      pendingIn += p.amount;
    }
  }

  const debtorRemaining = Math.max(0, Math.abs(fromNet) - pendingOut);
  const creditorRemaining = Math.max(0, toNet - pendingIn);
  return Math.min(debtorRemaining, creditorRemaining);
}

// Validasi nominal potong utang lintas event biar nggak kelebihan
/**
 * Validates that a proposed cross-event offset fits within BOTH:
 * - caller's remaining unreserved debt in sourceEventId, AND
 * - counterparty's remaining unreserved debt to caller in targetEventId.
 */
export function validateOffsetAmounts(
  sourceMaxPayable: number,
  targetMaxPayable: number,
  amount: number,
): void {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new BadRequestException(
      'Nominal offset harus berupa bilangan bulat lebih dari Rp0.',
    );
  }
  if (amount > sourceMaxPayable) {
    throw new BadRequestException(
      `Nominal offset melebihi sisa utangmu di event asal (maksimal Rp${sourceMaxPayable.toLocaleString('id-ID')}).`,
    );
  }
  if (amount > targetMaxPayable) {
    throw new BadRequestException(
      `Nominal offset melebihi sisa piutangmu di event tujuan (maksimal Rp${targetMaxPayable.toLocaleString('id-ID')}).`,
    );
  }
}
