import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { InsufficientCreditsException } from '../common/errors/insufficient-credits.exception.js';

export interface CreditBalanceView {
  balance: number;
  reserved: number;
}

/**
 * Transactional credit wallet. `available = balance - reserved`.
 *
 *  - reserve:  hold N credits for an in-flight render (available must cover N).
 *  - consume:  finalize N reserved credits on success (balance -= N, reserved -= N).
 *  - release:  return N reserved credits on failure/cancel (reserved -= N).
 *
 * All mutations run inside `prisma.$transaction` and re-read the row so
 * concurrent renders cannot over-commit the wallet.
 */
@Injectable()
export class CreditService {
  constructor(private readonly prisma: PrismaService) {}

  async getBalance(userId: string): Promise<CreditBalanceView> {
    const wallet = await this.prisma.creditBalance.findUnique({
      where: { userId },
    });
    if (!wallet) throw new NotFoundException('Credit balance not found');
    return { balance: wallet.balance, reserved: wallet.reserved };
  }

  async reserve(userId: string, n: number): Promise<CreditBalanceView> {
    if (n <= 0) return this.getBalance(userId);
    return this.prisma.$transaction(async (tx) => {
      const wallet = await tx.creditBalance.findUnique({ where: { userId } });
      if (!wallet) throw new NotFoundException('Credit balance not found');
      const available = wallet.balance - wallet.reserved;
      if (available < n) {
        throw new InsufficientCreditsException(n, available);
      }
      const updated = await tx.creditBalance.update({
        where: { userId },
        data: { reserved: { increment: n } },
      });
      return { balance: updated.balance, reserved: updated.reserved };
    });
  }

  async consume(userId: string, n: number): Promise<CreditBalanceView> {
    if (n <= 0) return this.getBalance(userId);
    return this.prisma.$transaction(async (tx) => {
      const wallet = await tx.creditBalance.findUnique({ where: { userId } });
      if (!wallet) throw new NotFoundException('Credit balance not found');
      // Clamp so a double-consume can never drive values negative.
      const consumeReserved = Math.min(n, wallet.reserved);
      const consumeBalance = Math.min(n, wallet.balance);
      const updated = await tx.creditBalance.update({
        where: { userId },
        data: {
          balance: { decrement: consumeBalance },
          reserved: { decrement: consumeReserved },
        },
      });
      return { balance: updated.balance, reserved: updated.reserved };
    });
  }

  async release(userId: string, n: number): Promise<CreditBalanceView> {
    if (n <= 0) return this.getBalance(userId);
    return this.prisma.$transaction(async (tx) => {
      const wallet = await tx.creditBalance.findUnique({ where: { userId } });
      if (!wallet) throw new NotFoundException('Credit balance not found');
      const release = Math.min(n, wallet.reserved);
      const updated = await tx.creditBalance.update({
        where: { userId },
        data: { reserved: { decrement: release } },
      });
      return { balance: updated.balance, reserved: updated.reserved };
    });
  }
}
