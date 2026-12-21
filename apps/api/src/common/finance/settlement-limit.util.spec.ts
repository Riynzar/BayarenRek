import { BadRequestException } from '@nestjs/common';
import {
  computeMaxPayableAmount,
  validateOffsetAmounts,
} from './settlement-limit.util';

describe('settlement-limit.util (TDD)', () => {
  it('computes max payable accounting for debtor debt, creditor credit, and pending reservations', () => {
    const netByUser = new Map<string, number>([
      ['andi', 26000],
      ['abdul', -13000],
      ['budi', -13000],
    ]);

    // No pending settlements yet -> Abdul can pay Andi up to 13k
    expect(computeMaxPayableAmount(netByUser, [], 'abdul', 'andi')).toBe(13000);

    // With pending 10k from Abdul to Andi -> only 3k remains
    expect(
      computeMaxPayableAmount(
        netByUser,
        [{ fromUserId: 'abdul', toUserId: 'andi', amount: 10000 }],
        'abdul',
        'andi',
      ),
    ).toBe(3000);

    // Creditor Andi cannot pay debtor Abdul
    expect(computeMaxPayableAmount(netByUser, [], 'andi', 'abdul')).toBe(0);

    // If Budi also has a pending 20k toward Andi (only 6k credit left for Andi), Abdul is capped at min(13k, 6k) = 6k
    expect(
      computeMaxPayableAmount(
        netByUser,
        [{ fromUserId: 'budi', toUserId: 'andi', amount: 20000 }],
        'abdul',
        'andi',
      ),
    ).toBe(6000);
  });

  it('validates offset amount against both source remaining debt and target remaining credit', () => {
    // Abdul owes Andi 13k in source (Event B), Andi owes Abdul 15k in target (Event A)
    expect(() => validateOffsetAmounts(13000, 15000, 13000)).not.toThrow();
    expect(() => validateOffsetAmounts(13000, 15000, 10000)).not.toThrow();

    // Exceeds source remaining debt (14k > 13k) -> 400
    expect(() => validateOffsetAmounts(13000, 15000, 14000)).toThrow(
      BadRequestException,
    );

    // Exceeds target remaining credit -> 400
    expect(() => validateOffsetAmounts(15000, 12000, 13000)).toThrow(
      BadRequestException,
    );

    // Non-positive or float -> 400
    expect(() => validateOffsetAmounts(13000, 15000, 0)).toThrow(
      BadRequestException,
    );
    expect(() => validateOffsetAmounts(13000, 15000, 100.5)).toThrow(
      BadRequestException,
    );
  });
});
