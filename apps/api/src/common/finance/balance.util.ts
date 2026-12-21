export interface BalanceUserInfo {
  id: string;
  name: string;
  username: string;
  avatarPath: string | null;
}

export interface BalanceExpenseInput {
  paidById: string;
  totalAmount: number;
  shares: Array<{ userId: string; amountOwed: number }>;
}

export interface BalanceSettlementInput {
  fromUserId: string;
  toUserId: string;
  amount: number;
}

export interface MemberBalance {
  user: BalanceUserInfo;
  totalPaid: number;
  totalOwed: number;
  settledOut: number;
  settledIn: number;
  net: number;
}

export interface SimplifiedTransfer {
  fromUserId: string;
  toUserId: string;
  amount: number;
}

export interface EventBalanceSummary {
  balances: MemberBalance[];
  transfers: SimplifiedTransfer[];
  isSettled: boolean;
}

// Hitung saldo bersih tiap anggota & penyederhanaan utang greedy
/**
 * Computes per-member net balances and minimal greedy settlement transfers.
 *
 * Net formula (strictly CONFIRMED settlements only):
 *   net = totalPaid - totalOwed + settledOut - settledIn
 * Why:
 *   - Paying an expense increases credit (+totalPaid).
 *   - Owing a share increases debt (-totalOwed).
 *   - Sending a confirmed settlement out reduces debt (+settledOut).
 *   - Receiving a confirmed settlement in reduces credit (-settledIn).
 */
export function computeEventBalances(
  members: BalanceUserInfo[],
  expenses: BalanceExpenseInput[],
  confirmedSettlements: BalanceSettlementInput[],
): EventBalanceSummary {
  const paidMap = new Map<string, number>();
  const owedMap = new Map<string, number>();
  const settledOutMap = new Map<string, number>();
  const settledInMap = new Map<string, number>();

  for (const m of members) {
    paidMap.set(m.id, 0);
    owedMap.set(m.id, 0);
    settledOutMap.set(m.id, 0);
    settledInMap.set(m.id, 0);
  }

  for (const exp of expenses) {
    paidMap.set(exp.paidById, (paidMap.get(exp.paidById) ?? 0) + exp.totalAmount);
    for (const share of exp.shares) {
      owedMap.set(
        share.userId,
        (owedMap.get(share.userId) ?? 0) + share.amountOwed,
      );
    }
  }

  for (const s of confirmedSettlements) {
    settledOutMap.set(
      s.fromUserId,
      (settledOutMap.get(s.fromUserId) ?? 0) + s.amount,
    );
    settledInMap.set(
      s.toUserId,
      (settledInMap.get(s.toUserId) ?? 0) + s.amount,
    );
  }

  const balances: MemberBalance[] = members.map((user) => {
    const totalPaid = paidMap.get(user.id) ?? 0;
    const totalOwed = owedMap.get(user.id) ?? 0;
    const settledOut = settledOutMap.get(user.id) ?? 0;
    const settledIn = settledInMap.get(user.id) ?? 0;
    const net = totalPaid - totalOwed + settledOut - settledIn;
    return {
      user,
      totalPaid,
      totalOwed,
      settledOut,
      settledIn,
      net,
    };
  });

  // Greedy debt simplification: repeatedly pair largest debtor with largest creditor.
  const creditors = balances
    .filter((b) => b.net > 0)
    .map((b) => ({ userId: b.user.id, amount: b.net }))
    .sort((a, b) => b.amount - a.amount || a.userId.localeCompare(b.userId));

  const debtors = balances
    .filter((b) => b.net < 0)
    .map((b) => ({ userId: b.user.id, amount: Math.abs(b.net) }))
    .sort((a, b) => b.amount - a.amount || a.userId.localeCompare(b.userId));

  const transfers: SimplifiedTransfer[] = [];
  let ci = 0;
  let di = 0;

  while (ci < creditors.length && di < debtors.length) {
    const creditor = creditors[ci];
    const debtor = debtors[di];
    const transferAmount = Math.min(creditor.amount, debtor.amount);

    if (transferAmount > 0) {
      transfers.push({
        fromUserId: debtor.userId,
        toUserId: creditor.userId,
        amount: transferAmount,
      });
    }

    creditor.amount -= transferAmount;
    debtor.amount -= transferAmount;

    if (creditor.amount === 0) ci++;
    if (debtor.amount === 0) di++;
  }

  // Event is SETTLED only if it has >= 1 expense AND every member's net balance is 0.
  const isSettled =
    expenses.length > 0 && balances.every((b) => b.net === 0);

  return { balances, transfers, isSettled };
}
