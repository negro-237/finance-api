import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Put,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Matches } from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BudgetPushService } from './budget-push.service.js';

class RegisterDeviceDto {
  @Matches(/^[A-Za-z0-9_-]{22}$/)
  installationId: string;
}

type AuthRequest = { user: { userId: number; sessionId?: string } };

@Controller('push-devices')
@UseGuards(JwtAuthGuard)
export class PushDeviceController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly push: BudgetPushService,
  ) {}

  @Put(':id')
  @HttpCode(204)
  async register(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: RegisterDeviceDto,
    @Req() { user }: AuthRequest,
  ) {
    const sessionId = user.sessionId;
    if (!sessionId) throw new UnauthorizedException();
    if (!this.push.configured) throw new ServiceUnavailableException();
    const target = dto.installationId;
    await this.prisma.$transaction(async (tx) => {
      await tx.pushDevice.deleteMany({ where: { target, id: { not: id } } });
      const existing = await tx.pushDevice.findUnique({ where: { id } });
      if (existing && existing.sessionId !== sessionId) {
        await tx.budgetPushDelivery.deleteMany({
          where: { deviceId: id, completedAt: null },
        });
      }
      await tx.pushDevice.upsert({
        where: { id },
        create: { id, target, sessionId },
        update: { target, sessionId },
      });
    });
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() { user }: AuthRequest,
  ) {
    if (!user.sessionId) throw new UnauthorizedException();
    await this.prisma.pushDevice.deleteMany({
      where: { id, sessionId: user.sessionId },
    });
  }
}
