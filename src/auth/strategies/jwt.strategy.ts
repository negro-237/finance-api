import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
    });
  }

  async validate(payload: {
    sub: number;
    email: string;
    sid?: string;
    version?: number;
  }) {
    if (!payload.sub || !payload.email) {
      throw new UnauthorizedException();
    }
    if (payload.sid) {
      const session = await this.prisma.authSession.findFirst({
        where: {
          id: payload.sid,
          userId: payload.sub,
          expiresAt: { gt: new Date() },
          user: { passwordVersion: payload.version ?? 0 },
        },
        select: { id: true },
      });
      if (!session) throw new UnauthorizedException();
    } else {
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub, passwordVersion: payload.version ?? 0 },
        select: { id: true },
      });
      if (!user) throw new UnauthorizedException();
    }

    return {
      userId: payload.sub,
      email: payload.email,
      sessionId: payload.sid,
    };
  }
}
