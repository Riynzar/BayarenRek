import { BadRequestException } from '@nestjs/common';
import { SplitType } from '@prisma/client';
import { computeExpenseSplit } from './money-split.util';

describe('computeExpenseSplit (TDD)', () => {
  it('splits EQUAL expense evenly and assigns remainder to paidById when participating', () => {
    // 10000 + 0 - 0 = 10000 split among 3 -> 3333, 3333, 3333 + rem 1 to payer (u2)
    const result = computeExpenseSplit({
      splitType: SplitType.EQUAL,
      paidById: 'u2',
      subtotalAmount: 10000,
      taxAndServiceAmount: 0,
      discountAmount: 0,
      participantIds: ['u1', 'u2', 'u3'],
    });

    expect(result.subtotalAmount).toBe(10000);
    expect(result.totalAmount).toBe(10000);
    expect(result.shares).toEqual([
      { userId: 'u1', amountOwed: 3333 },
      { userId: 'u2', amountOwed: 3334 },
      { userId: 'u3', amountOwed: 3333 },
    ]);
    expect(result.shares.reduce((s, x) => s + x.amountOwed, 0)).toBe(
      result.totalAmount,
    );
  });

  it('assigns EQUAL remainder to first participant when paidById is not participating', () => {
    const result = computeExpenseSplit({
      splitType: SplitType.EQUAL,
      paidById: 'u9',
      subtotalAmount: 10000,
      taxAndServiceAmount: 500,
      discountAmount: 499,
      participantIds: ['u1', 'u2', 'u3'],
    });

    // total = 10001 -> 3333 each + 2 remainder to first participant u1 -> 3335
    expect(result.totalAmount).toBe(10001);
    expect(result.shares).toEqual([
      { userId: 'u1', amountOwed: 3335 },
      { userId: 'u2', amountOwed: 3333 },
      { userId: 'u3', amountOwed: 3333 },
    ]);
    expect(result.shares.reduce((s, x) => s + x.amountOwed, 0)).toBe(10001);
  });

  it('computes ITEMIZED split with shared items, tax, and discount via largest remainder method', () => {
    // Item 1: 2 x 10000 = 20000 -> [u1]
    // Item 2: 1 x 10000 = 10000 -> [u2, u3] (5000 each)
    // Item 3: 1 x 10001 = 10001 -> [u1, u2, u3] (3334 to u1 [first], 3333 to u2, 3333 to u3)
    //Wait: check sum of item 3: 3333*3 = 9999, rem = 2 -> first assignee u1 gets 3335!
    // Subtotals: u1 = 23335, u2 = 8333, u3 = 8333 (sum = 40001)
    // Tax = 4000, Discount = 1500 -> total = 42501
    const result = computeExpenseSplit({
      splitType: SplitType.ITEMIZED,
      paidById: 'u2',
      taxAndServiceAmount: 4000,
      discountAmount: 1500,
      items: [
        { name: 'Steak', quantity: 2, price: 10000, assignedUserIds: ['u1'] },
        {
          name: 'Fries',
          quantity: 1,
          price: 10000,
          assignedUserIds: ['u2', 'u3'],
        },
        {
          name: 'Pizza',
          quantity: 1,
          price: 10001,
          assignedUserIds: ['u1', 'u2', 'u3'],
        },
      ],
    });

    expect(result.subtotalAmount).toBe(40001);
    expect(result.totalAmount).toBe(42501);
    const sum = result.shares.reduce((s, x) => s + x.amountOwed, 0);
    expect(sum).toBe(result.totalAmount);
    expect(result.shares.every((s) => Number.isInteger(s.amountOwed) && s.amountOwed >= 0)).toBe(true);
  });

  it('reproduces seed Event B exact ITEMIZED split (Rp13.000 each)', () => {
    const result = computeExpenseSplit({
      splitType: SplitType.ITEMIZED,
      paidById: 'andi',
      taxAndServiceAmount: 3000,
      discountAmount: 0,
      items: [
        { name: 'Kopi', quantity: 1, price: 12000, assignedUserIds: ['abdul'] },
        { name: 'Mie', quantity: 1, price: 8000, assignedUserIds: ['andi'] },
        { name: 'Teh', quantity: 1, price: 8000, assignedUserIds: ['budi'] },
        {
          name: 'Kentang',
          quantity: 1,
          price: 8000,
          assignedUserIds: ['andi', 'budi'],
        },
      ],
    });

    expect(result.subtotalAmount).toBe(36000);
    expect(result.totalAmount).toBe(39000);
    const byUser = Object.fromEntries(
      result.shares.map((s) => [s.userId, s.amountOwed]),
    );
    expect(byUser).toEqual({ abdul: 13000, andi: 13000, budi: 13000 });
  });

  it('rejects negative, non-integer, excessive discount, and empty assignees', () => {
    expect(() =>
      computeExpenseSplit({
        splitType: SplitType.EQUAL,
        paidById: 'u1',
        subtotalAmount: 10000,
        taxAndServiceAmount: 0,
        discountAmount: 10001,
        participantIds: ['u1'],
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      computeExpenseSplit({
        splitType: SplitType.EQUAL,
        paidById: 'u1',
        subtotalAmount: 100.5,
        taxAndServiceAmount: 0,
        discountAmount: 0,
        participantIds: ['u1'],
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      computeExpenseSplit({
        splitType: SplitType.ITEMIZED,
        paidById: 'u1',
        taxAndServiceAmount: 0,
        discountAmount: 0,
        items: [{ name: 'Tea', quantity: 1, price: 5000, assignedUserIds: [] }],
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      computeExpenseSplit({
        splitType: SplitType.EQUAL,
        paidById: 'u1',
        subtotalAmount: 10000,
        taxAndServiceAmount: 0,
        discountAmount: 0,
        participantIds: [],
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      computeExpenseSplit({
        splitType: SplitType.ITEMIZED,
        paidById: 'u1',
        taxAndServiceAmount: 0,
        discountAmount: 0,
        items: [],
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      computeExpenseSplit({
        splitType: SplitType.ITEMIZED,
        paidById: 'u1',
        taxAndServiceAmount: 0,
        discountAmount: 0,
        items: [{ name: 'Tea', quantity: 0, price: 5000, assignedUserIds: ['u1'] }],
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      computeExpenseSplit({
        splitType: SplitType.ITEMIZED,
        paidById: 'u1',
        taxAndServiceAmount: 0,
        discountAmount: 99999,
        items: [{ name: 'Tea', quantity: 1, price: 5000, assignedUserIds: ['u1'] }],
      }),
    ).toThrow(BadRequestException);
  });

  it('handles zero-subtotal itemized with tax and largest-remainder tie-breaks cleanly', () => {
    const res = computeExpenseSplit({
      splitType: SplitType.ITEMIZED,
      paidById: 'u2',
      taxAndServiceAmount: 5,
      discountAmount: 0,
      items: [
        { name: 'Promo', quantity: 1, price: 0, assignedUserIds: ['u1', 'u2'] },
      ],
    });
    expect(res.totalAmount).toBe(5);
    expect(res.shares.reduce((s, x) => s + x.amountOwed, 0)).toBe(5);
    // Tie remainder 1 goes to paidById (u2) -> u2 gets 3, u1 gets 2
    expect(res.shares.find((s) => s.userId === 'u2')?.amountOwed).toBe(3);
  });
});
