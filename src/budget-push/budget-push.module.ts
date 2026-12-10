import { Module } from '@nestjs/common';
import { BudgetPushService } from './budget-push.service.js';
import { PushDeviceController } from './push-device.controller.js';

@Module({
  controllers: [PushDeviceController],
  providers: [BudgetPushService],
  exports: [BudgetPushService],
})
export class BudgetPushModule {}
