import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';

import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

type Expense = {
  type: string;
  categoryId: number;
  date: Date;
  amount: Prisma.Decimal;
};

export function budgetThreshold(
  amount: Prisma.Decimal,
  spent: Prisma.Decimal,
): number {
  if (amount.lte(0) || spent.mul(5).lt(amount.mul(4))) return 0;
  return spent.gte(amount) ? 100 : 80;
}

@Injectable()
export class BudgetPushService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BudgetPushService.name);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  get configured() {
    return Boolean(this.config.get<string>('GOOGLE_APPLICATION_CREDENTIALS'));
  }

  onModuleInit() {
    if (!this.configured) return;
    this.timer = setInterval(() => void this.deliver(), 5000);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async enqueue(
    tx: Prisma.TransactionClient,
    userId: number,
    expense: Expense,
    previous?: Expense,
  ): Promise<void> {
    if (!this.configured || expense.type !== 'EXPENSE') return;

    const year = expense.date.getFullYear();
    const month = expense.date.getMonth() + 1;
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 1);
    const budget = await tx.budget.findUnique({
      where: {
        userId_categoryId_month_year: {
          userId,
          categoryId: expense.categoryId,
          month,
          year,
        },
      },
      select: { id: true, amount: true },
    });
    if (!budget) return;

    const devices = await tx.pushDevice.findMany({
      where: { session: { userId } },
      select: { id: true },
    });
    if (devices.length === 0) return;

    const currencies = await tx.account.findMany({
      where: { userId },
      distinct: ['currency'],
      select: { currency: true },
    });
    if (currencies.length !== 1) return;

    const { _sum } = await tx.transaction.aggregate({
      where: {
        userId,
        categoryId: expense.categoryId,
        type: 'EXPENSE',
        date: { gte: start, lt: end },
      },
      _sum: { amount: true },
    });
    const spent = _sum.amount ?? new Prisma.Decimal(0);
    const before = spent
      .sub(expense.amount)
      .add(
        previous?.type === 'EXPENSE' &&
          previous.categoryId === expense.categoryId &&
          previous.date >= start &&
          previous.date < end
          ? previous.amount
          : 0,
      );
    const threshold = budgetThreshold(budget.amount, spent);
    if (threshold <= budgetThreshold(budget.amount, before)) return;

    const recorded = await tx.budgetPushAlert.findFirst({
      where: {
        budgetId: budget.id,
        year,
        month,
        threshold: { gte: threshold },
      },
      select: { id: true },
    });
    if (recorded) return;

    await tx.budgetPushAlert.create({
      data: {
        budgetId: budget.id,
        year,
        month,
        threshold,
        deliveries: {
          createMany: { data: devices.map(({ id }) => ({ deviceId: id })) },
        },
      },
    });
  }

  private async deliver() {
    if (this.running) return;
    this.running = true;
    try {
      const app =
        getApps().find(({ name }) => name === 'finance-push') ??
        initializeApp(
          {
            credential: applicationDefault(),
            projectId:
              this.config.get<string>('FIREBASE_PROJECT_ID') ?? 'finance-6fc4f',
          },
          'finance-push',
        );
      const due = await this.prisma.budgetPushDelivery.findMany({
        where: { completedAt: null, nextTryAt: { lte: new Date() } },
        orderBy: { id: 'asc' },
        take: 25,
        select: { id: true, attempts: true },
      });
      for (const candidate of due) {
        const lease = await this.prisma.budgetPushDelivery.updateMany({
          where: {
            id: candidate.id,
            completedAt: null,
            nextTryAt: { lte: new Date() },
          },
          data: {
            attempts: { increment: 1 },
            nextTryAt: new Date(Date.now() + 120_000),
          },
        });
        if (lease.count === 0) continue;
        const delivery = await this.prisma.budgetPushDelivery.findUnique({
          where: { id: candidate.id },
          include: {
            alert: { include: { budget: true } },
            device: { include: { session: true } },
          },
        });
        if (!delivery) continue;
        const { alert, device } = delivery;
        // A user can re-register an installation after switching accounts.
        if (alert.budget.userId !== device.session.userId) {
          await this.complete(delivery.id);
          continue;
        }
        try {
          await getMessaging(app).send({
            fid: device.target,
            notification: {
              title: 'Alerte de budget',
              body:
                alert.threshold === 100
                  ? 'La limite de votre budget est atteinte ou dépassée.'
                  : 'Vous avez utilisé au moins 80 % de votre budget.',
            },
            data: {
              kind: 'budget_alert',
              owner: String(alert.budget.userId),
              budgetId: String(alert.budgetId),
              year: String(alert.year),
              month: String(alert.month),
              threshold: String(alert.threshold),
              alertId: String(alert.id),
            },
            android: {
              priority: 'high',
              ttl: 24 * 60 * 60 * 1000,
              notification: {
                channelId: 'budget_alerts',
                tag: `budget-alert-${alert.id}`,
                icon: 'ic_budget_alert',
              },
            },
          });
          await this.complete(delivery.id);
        } catch (error) {
          const code = (error as { code?: string })?.code;
          if (
            code === 'messaging/registration-token-not-registered' ||
            code === 'messaging/invalid-registration-token'
          ) {
            const removed = await this.prisma.pushDevice.deleteMany({
              where: {
                id: device.id,
                target: device.target,
                sessionId: device.sessionId,
              },
            });
            if (removed.count === 0) {
              await this.prisma.budgetPushDelivery.updateMany({
                where: { id: delivery.id, completedAt: null },
                data: { nextTryAt: new Date() },
              });
            }
          } else {
            this.logger.warn(
              `Budget push delivery failed (${code ?? 'unknown'}).`,
            );
            await this.prisma.budgetPushDelivery.updateMany({
              where: { id: delivery.id, completedAt: null },
              data: {
                nextTryAt: new Date(
                  Date.now() +
                    Math.min(3600, 15 * 2 ** Math.min(candidate.attempts, 8)) *
                      1000,
                ),
              },
            });
          }
        }
      }
    } catch (_) {
      this.logger.warn('Unable to process queued budget notifications.');
    } finally {
      this.running = false;
    }
  }

  private async complete(id: number) {
    await this.prisma.budgetPushDelivery.updateMany({
      where: { id },
      data: { completedAt: new Date() },
    });
  }
}
