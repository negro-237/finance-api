import {
  Controller,
  Get,
  Headers,
  HttpStatus,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { compare } from 'bcrypt';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';
import { usersPage } from './admin.page.js';

const pageSize = 25;

@ApiExcludeController()
@Controller('admin')
export class AdminController {
  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async users(
    @Headers('authorization') authorization: string | undefined,
    @Query('page') requestedPage: string | undefined,
    @Res() response: Response,
  ) {
    response.set({
      'Cache-Control': 'no-store',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
    });
    // Browser HTTP authentication may be reused automatically. Keep this page same-origin.
    response.removeHeader('Access-Control-Allow-Origin');
    response.removeHeader('Access-Control-Allow-Credentials');

    const hash = this.config
      .get<string>('ADMIN_DASHBOARD_PASSWORD_HASH')
      ?.trim();
    if (!hash) return response.sendStatus(HttpStatus.NOT_FOUND);
    if (!(await this.isAdmin(authorization, hash))) {
      return response
        .status(HttpStatus.UNAUTHORIZED)
        .set(
          'WWW-Authenticate',
          'Basic realm="Finance administration", charset="UTF-8"',
        )
        .type('text')
        .send('Identifiants administrateur requis.');
    }

    const { total, page, lastPage, users } = await this.prisma.$transaction(
      async (tx) => {
        const total = await tx.user.count();
        const lastPage = Math.max(1, Math.ceil(total / pageSize));
        const number = Number(requestedPage);
        const page = Number.isSafeInteger(number)
          ? Math.min(lastPage, Math.max(1, number))
          : 1;
        const users = await tx.user.findMany({
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: {
            firstName: true,
            lastName: true,
            email: true,
            createdAt: true,
            emailVerified: true,
          },
        });
        return { total, page, lastPage, users };
      },
    );

    return response.type('html').send(usersPage(users, total, page, lastPage));
  }

  private async isAdmin(header: string | undefined, hash: string) {
    const token = header?.match(/^Basic ([A-Za-z0-9+/]{1,104}={0,2})$/i)?.[1];
    if (!token) return false;
    const credential = Buffer.from(token, 'base64').toString('utf8');
    if (!credential.startsWith('admin:')) return false;
    const password = credential.slice('admin:'.length);
    if (!password || Buffer.byteLength(password) > 72) return false;
    return compare(password, hash);
  }
}
