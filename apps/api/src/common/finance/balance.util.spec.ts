import { computeEventBalances } from './balance.util';

describe('computeEventBalances (TDD)', () => {
  it('satisfies Section 3.5 sanity check: debtor net -13k + confirmed 13k transfer -> both nets become 0', () => {
    const members = [
      { id: 'andi', name: 'Andi', username: 'andi', avatarPath: null },
      { id: 'abdul', name: 'Abdul', username: 'abdul', avatarPath: null },
    ];

    // Andi paid 26k split equally -> Andi +13k, Abdul -13k
    const expenses = [
      {
        paidById: 'andi',
        totalAmount: 26000,
        shares: [
          { userId: 'andi', amountOwed: 13000 },
          { userId: 'abdul', amountOwed: 13000 },
        ],
      },
    ];

    const before = computeEventBalances(members, expenses, []);
    expect(before.isSettled).toBe(false);
    expect(before.balances.find((b) => b.user.id === 'abdul')?.net).toBe(-13000);
    expect(before.balances.find((b) => b.user.id === 'andi')?.net).toBe(13000);
    expect(before.transfers).toEqual([
      { fromUserId: 'abdul', toUserId: 'andi', amount: 13000 },
    ]);

    // After Abdul confirms a 13k transfer to Andi -> both become 0 and event isSettled
    const after = computeEventBalances(members, expenses, [
      { fromUserId: 'abdul', toUserId: 'andi', amount: 13000 },
    ]);
    expect(after.isSettled).toBe(true);
    expect(after.balances.find((b) => b.user.id === 'abdul')?.net).toBe(0);
    expect(after.balances.find((b) => b.user.id === 'andi')?.net).toBe(0);
    expect(after.transfers).toEqual([]);
  });

  it('simplifies multi-payer group debts using greedy largest-creditor vs largest-debtor matching', () => {
    const members = [
      { id: 'a', name: 'A', username: 'a', avatarPath: null },
      { id: 'b', name: 'B', username: 'b', avatarPath: null },
      { id: 'c', name: 'C', username: 'c', avatarPath: null },
      { id: 'd', name: 'D', username: 'd', avatarPath: null },
    ];

    // A paid 60k (owed 15k -> +45k), B paid 20k (owed 15k -> +5k), C owed 30k (-30k), D owed 20k (-20k)
    const expenses = [
      {
        paidById: 'a',
        totalAmount: 60000,
        shares: [
          { userId: 'a', amountOwed: 15000 },
          { userId: 'b', amountOwed: 15000 },
          { userId: 'c', amountOwed: 20000 },
          { userId: 'd', amountOwed: 10000 },
        ],
      },
      {
        paidById: 'b',
        totalAmount: 20000,
        shares: [
          { userId: 'c', amountOwed: 10000 },
          { userId: 'd', amountOwed: 10000 },
        ],
      },
    ];

    const result = computeEventBalances(members, expenses, []);
    expect(result.isSettled).toBe(false);
    // Creditors: a (+45k), b (+5k). Debtors: c (-30k), d (-20k).
    // Greedy: c -> a (30k), d -> a (15k), d -> b (5k)
    expect(result.transfers).toEqual([
      { fromUserId: 'c', toUserId: 'a', amount: 30000 },
      { fromUserId: 'd', toUserId: 'a', amount: 15000 },
      { fromUserId: 'd', toUserId: 'b', amount: 5000 },
    ]);
  });

  it('marks event with zero expenses as NOT settled', () => {
    const members = [{ id: 'a', name: 'A', username: 'a', avatarPath: null }];
    const result = computeEventBalances(members, [], []);
    expect(result.isSettled).toBe(false);
  });
});
