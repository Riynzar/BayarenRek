import { BadRequestException } from '@nestjs/common';
import { SplitType } from '@prisma/client';

export interface SplitItemInput {
  name: string;
  quantity: number;
  price: number;
  assignedUserIds: string[];
}

export interface EqualSplitInput {
  splitType: typeof SplitType.EQUAL;
  paidById: string;
  subtotalAmount: number;
  taxAndServiceAmount: number;
  discountAmount: number;
  participantIds: string[];
}

export interface ItemizedSplitInput {
  splitType: typeof SplitType.ITEMIZED;
  paidById: string;
  taxAndServiceAmount: number;
  discountAmount: number;
  items: SplitItemInput[];
}

export type ComputeSplitInput = EqualSplitInput | ItemizedSplitInput;

export interface ComputedShare {
  userId: string;
  amountOwed: number;
}

export interface ComputedSplitResult {
  subtotalAmount: number;
  taxAndServiceAmount: number;
  discountAmount: number;
  totalAmount: number;
  shares: ComputedShare[];
}

// Pastikan nominal Rupiah berupa bilangan bulat >= 0
function assertNonNegativeInt(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new BadRequestException(
      `${fieldName} harus berupa bilangan bulat non-negatif.`,
    );
  }
  return value;
}

// Bagi pajak/diskon proporsional pakai metode largest remainder (tanpa float)
/**
 * Distributes `totalToAllocate` proportionally across users according to integer
 * `weights` using the largest remainder method with pure integer arithmetic.
 * Why: Using `(weight * total) % sumWeights` avoids IEEE-754 floating-point
 * drift when ranking fractional remainders.
 */
function distributeByLargestRemainder(
  userOrder: string[],
  weights: Map<string, number>,
  totalToAllocate: number,
  paidById: string,
): Map<string, number> {
  const allocated = new Map<string, number>();
  if (totalToAllocate === 0 || userOrder.length === 0) {
    for (const userId of userOrder) {
      allocated.set(userId, 0);
    }
    return allocated;
  }

  let totalWeight = 0;
  for (const userId of userOrder) {
    totalWeight += weights.get(userId) ?? 0;
  }

  // Fallback to equal weights if every item subtotal is 0 (e.g., Rp0 items + tax).
  const effectiveWeight = (userId: string) =>
    totalWeight > 0 ? (weights.get(userId) ?? 0) : 1;
  const denom = totalWeight > 0 ? totalWeight : userOrder.length;

  let floorSum = 0;
  const remainders: Array<{ userId: string; remainder: number; orderIdx: number }> = [];

  userOrder.forEach((userId, orderIdx) => {
    const numerator = effectiveWeight(userId) * totalToAllocate;
    const base = Math.floor(numerator / denom);
    const remainder = numerator % denom;
    allocated.set(userId, base);
    floorSum += base;
    remainders.push({ userId, remainder, orderIdx });
  });

  const leftover = totalToAllocate - floorSum;
  remainders.sort((a, b) => {
    if (b.remainder !== a.remainder) {
      return b.remainder - a.remainder;
    }
    // Deterministic tie-break: payer absorbs ties first, then original participant order.
    if (a.userId === paidById && b.userId !== paidById) return -1;
    if (b.userId === paidById && a.userId !== paidById) return 1;
    return a.orderIdx - b.orderIdx;
  });

  for (let i = 0; i < leftover; i++) {
    const target = remainders[i].userId;
    allocated.set(target, (allocated.get(target) ?? 0) + 1);
  }

  return allocated;
}

// Mesin utama hitung split bill (EQUAL / ITEMIZED) presisi Rupiah
/**
 * Single pure function responsible for all Rupiah expense splits.
 * Guarantees the strict invariant: sum(shares.amountOwed) === totalAmount.
 */
export function computeExpenseSplit(
  input: ComputeSplitInput,
): ComputedSplitResult {
  const tax = assertNonNegativeInt(
    input.taxAndServiceAmount,
    'Pajak dan servis',
  );
  const discount = assertNonNegativeInt(input.discountAmount, 'Diskon');

  if (input.splitType === SplitType.EQUAL) {
    const subtotal = assertNonNegativeInt(input.subtotalAmount, 'Subtotal');
    const uniqueParticipants = Array.from(new Set(input.participantIds ?? []));
    if (uniqueParticipants.length === 0) {
      throw new BadRequestException(
        'Minimal satu peserta harus dipilih untuk bagi rata.',
      );
    }

    if (discount > subtotal + tax) {
      throw new BadRequestException(
        'Diskon tidak boleh melebihi subtotal ditambah pajak dan servis.',
      );
    }

    const totalAmount = subtotal + tax - discount;
    const count = uniqueParticipants.length;
    const baseShare = Math.floor(totalAmount / count);
    const remainder = totalAmount - baseShare * count;

    // Spec rule: remainder (0..n-1 Rp) goes to paidById if participating, else first participant.
    const remainderReceiver = uniqueParticipants.includes(input.paidById)
      ? input.paidById
      : uniqueParticipants[0];

    const shares: ComputedShare[] = uniqueParticipants.map((userId) => ({
      userId,
      amountOwed: baseShare + (userId === remainderReceiver ? remainder : 0),
    }));

    return {
      subtotalAmount: subtotal,
      taxAndServiceAmount: tax,
      discountAmount: discount,
      totalAmount,
      shares,
    };
  }

  // ITEMIZED split
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new BadRequestException(
      'Minimal satu item wajib diisi untuk pembagian per item.',
    );
  }

  const userOrder: string[] = [];
  const userSubtotals = new Map<string, number>();
  let subtotalAmount = 0;

  for (const item of input.items) {
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new BadRequestException(
        `Jumlah (quantity) item "${item.name}" harus bilangan bulat minimal 1.`,
      );
    }
    const price = assertNonNegativeInt(item.price, `Harga item "${item.name}"`);
    const assignees = Array.from(new Set(item.assignedUserIds ?? []));
    if (assignees.length === 0) {
      throw new BadRequestException(
        `Item "${item.name}" harus memiliki minimal satu orang yang ditagih.`,
      );
    }

    const lineCost = item.quantity * price;
    subtotalAmount += lineCost;

    const baseLine = Math.floor(lineCost / assignees.length);
    const lineRemainder = lineCost - baseLine * assignees.length;

    assignees.forEach((userId, idx) => {
      if (!userSubtotals.has(userId)) {
        userOrder.push(userId);
        userSubtotals.set(userId, 0);
      }
      // Spec rule: item rounding remainder goes to the first assignee of that item.
      const shareForItem = baseLine + (idx === 0 ? lineRemainder : 0);
      userSubtotals.set(userId, (userSubtotals.get(userId) ?? 0) + shareForItem);
    });
  }

  if (discount > subtotalAmount + tax) {
    throw new BadRequestException(
      'Diskon tidak boleh melebihi subtotal ditambah pajak dan servis.',
    );
  }

  const totalAmount = subtotalAmount + tax - discount;

  const taxMap = distributeByLargestRemainder(
    userOrder,
    userSubtotals,
    tax,
    input.paidById,
  );
  const discountMap = distributeByLargestRemainder(
    userOrder,
    userSubtotals,
    discount,
    input.paidById,
  );

  const shareMap = new Map<string, number>();
  let shareSum = 0;
  for (const userId of userOrder) {
    const raw =
      (userSubtotals.get(userId) ?? 0) +
      (taxMap.get(userId) ?? 0) -
      (discountMap.get(userId) ?? 0);
    const clamped = Math.max(0, raw);
    shareMap.set(userId, clamped);
    shareSum += clamped;
  }

  // Final leftover reconciliation (guards against clamping edge cases) -> payer or first participant.
  const finalLeftover = totalAmount - shareSum;
  if (finalLeftover !== 0 && userOrder.length > 0) {
    const sink = userOrder.includes(input.paidById)
      ? input.paidById
      : userOrder[0];
    shareMap.set(sink, (shareMap.get(sink) ?? 0) + finalLeftover);
  }

  const shares: ComputedShare[] = userOrder.map((userId) => ({
    userId,
    amountOwed: shareMap.get(userId) ?? 0,
  }));

  return {
    subtotalAmount,
    taxAndServiceAmount: tax,
    discountAmount: discount,
    totalAmount,
    shares,
  };
}
