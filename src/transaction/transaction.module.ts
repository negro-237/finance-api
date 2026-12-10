import { Module } from '@nestjs/common';

import { PrismaModule } from '../prisma/prisma.module.js';
import { BudgetPushModule } from '../budget-push/budget-push.module.js';

import { TransactionController } from './transaction.controller.js';
import { TransactionService } from './transaction.service.js';

@Module({
  imports: [PrismaModule, BudgetPushModule],
  controllers: [TransactionController],
  providers: [TransactionService],
})
export class TransactionModule {}
