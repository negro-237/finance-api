import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';

import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';

import type { User } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { EmailService } from '../email/email.service.js';

const passwordResetLifetimeMs = 10 * 60 * 1000;
const passwordResetResendDelayMs = 60 * 1000;
const passwordResetMaxAttempts = 5;
const refreshLifetimeSeconds = 7 * 24 * 60 * 60;
const missingAccountHash =
  '$2b$12$bF6uodekbLUYTdfRi8Ug3e.topohHZiSRx2sLicQfdDlDhf1YK.R.';
const refreshDigest = (token: string) =>
  createHash('sha256').update(token).digest('hex');
const sessionExpiry = () =>
  new Date(Date.now() + refreshLifetimeSeconds * 1000);

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly emailService: EmailService,
    private readonly configService: ConfigService,
  ) {}

  async register(dto: RegisterDto) {
    const existingUser = await this.prisma.user.findUnique({
      where: {
        email: dto.email,
      },
    });

    if (existingUser) {
      throw new ConflictException('An account with this email already exists');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 12);

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        password: hashedPassword,
        firstName: dto.firstName,
        lastName: dto.lastName,
      },
    });

    const verificationEmailSent = await this.createEmailVerification(
      user.email,
    );

    return {
      message: verificationEmailSent
        ? 'A verification code has been sent to your email.'
        : 'Account created. Request a new verification code to continue.',
      verificationEmailSent,
    };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: {
        email: dto.email,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordValid = await bcrypt.compare(dto.password, user.password);

    if (!passwordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.emailVerified) {
      throw new UnauthorizedException({
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Please verify your email address before logging in.',
      });
    }

    const sessionId = randomUUID();
    const tokens = await this.generateTokens(user, sessionId);
    await this.prisma.authSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        passwordVersion: user.passwordVersion,
        refreshHash: refreshDigest(tokens.refreshToken),
        expiresAt: sessionExpiry(),
      },
    });

    return {
      user: this.sanitizeUser(user),
      ...tokens,
    };
  }

  async getProfile(userId: number) {
    const profile = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        emailVerified: true,
      },
    });

    if (!profile) {
      throw new UnauthorizedException();
    }

    return profile;
  }

  private async generateTokens(
    user: Pick<User, 'id' | 'email' | 'passwordVersion'>,
    sessionId: string,
  ) {
    const payload = {
      sub: user.id,
      email: user.email,
      version: user.passwordVersion,
      sid: sessionId,
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      expiresIn: '15m',
    });

    const refreshToken = await this.jwtService.signAsync(payload, {
      secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      expiresIn: refreshLifetimeSeconds,
      jwtid: randomUUID(),
    });

    return {
      accessToken,
      refreshToken,
    };
  }

  private sanitizeUser(user: User) {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  private generateVerificationCode(): string {
    return randomInt(100000, 1000000).toString();
  }

  private async createEmailVerification(email: string): Promise<boolean> {
    const code = this.generateVerificationCode();

    const codeHash = await bcrypt.hash(code, 10);

    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await this.prisma.emailVerification.deleteMany({
      where: {
        email,
      },
    });

    await this.prisma.emailVerification.create({
      data: {
        email,
        codeHash,
        expiresAt,
      },
    });

    try {
      await this.emailService.sendVerificationCode(email, code);
      return true;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | null)?.code;
      this.logger.error(
        `Verification email delivery failed (${code ?? 'UNKNOWN'}).`,
      );
      return false;
    }
  }

  async verifyEmail(email: string, code: string) {
    const user = await this.prisma.user.findUnique({
      where: {
        email,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid verification request');
    }

    if (user.emailVerified) {
      return {
        message: 'Email is already verified.',
      };
    }

    const verification = await this.prisma.emailVerification.findFirst({
      where: {
        email,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (!verification) {
      throw new UnauthorizedException('Verification code not found.');
    }

    if (verification.expiresAt < new Date()) {
      throw new UnauthorizedException('Verification code has expired.');
    }

    if (verification.attempts >= 5) {
      throw new UnauthorizedException('Too many verification attempts.');
    }

    const valid = await bcrypt.compare(code, verification.codeHash);

    if (!valid) {
      await this.prisma.emailVerification.update({
        where: {
          id: verification.id,
        },
        data: {
          attempts: {
            increment: 1,
          },
        },
      });

      throw new UnauthorizedException('Invalid verification code.');
    }

    await this.prisma.user.update({
      where: {
        id: user.id,
      },
      data: {
        emailVerified: true,
      },
    });

    await this.prisma.emailVerification.delete({
      where: {
        id: verification.id,
      },
    });

    return {
      message: 'Email verified successfully.',
    };
  }

  async resendVerification(email: string) {
    const user = await this.prisma.user.findUnique({
      where: {
        email,
      },
    });

    if (user && !user.emailVerified) {
      const sent = await this.createEmailVerification(email);
      if (!sent) {
        throw new ServiceUnavailableException(
          'Unable to send a verification code. Please try again later.',
        );
      }
    }

    return {
      message: 'If this email requires verification, a new code has been sent.',
    };
  }

  async requestPasswordReset(email: string): Promise<void> {
    const code = this.generateVerificationCode();
    const codeHash = await bcrypt.hash(code, 10);
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true },
    });
    if (!user) return;

    const expiresAt = new Date(Date.now() + passwordResetLifetimeMs);
    const resendCutoff = new Date(
      expiresAt.getTime() - passwordResetResendDelayMs,
    );
    const issued = await this.prisma.user.updateMany({
      where: {
        id: user.id,
        OR: [
          { passwordResetExpiresAt: null },
          { passwordResetExpiresAt: { lte: resendCutoff } },
        ],
      },
      data: {
        passwordResetCodeHash: codeHash,
        passwordResetExpiresAt: expiresAt,
        passwordResetAttempts: 0,
      },
    });

    if (issued.count === 1) {
      void this.emailService
        .sendPasswordResetCode(user.email, code)
        .catch(() => {
          this.logger.error('Password reset email delivery failed.');
        });
    }
  }

  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: {
        id: true,
        passwordResetCodeHash: true,
        passwordResetExpiresAt: true,
        passwordResetAttempts: true,
      },
    });
    const invalidCode = () =>
      new UnauthorizedException({
        code: 'INVALID_PASSWORD_RESET_CODE',
        message: 'The password reset code is invalid or expired.',
      });
    if (
      !user?.passwordResetCodeHash ||
      !user.passwordResetExpiresAt ||
      user.passwordResetExpiresAt.getTime() <= Date.now() ||
      user.passwordResetAttempts >= passwordResetMaxAttempts
    ) {
      throw invalidCode();
    }

    const currentCode = () => ({
      id: user.id,
      passwordResetCodeHash: user.passwordResetCodeHash,
      passwordResetExpiresAt: { gt: new Date() },
      passwordResetAttempts: { lt: passwordResetMaxAttempts },
    });
    if (!(await bcrypt.compare(dto.code, user.passwordResetCodeHash))) {
      await this.prisma.user.updateMany({
        where: currentCode(),
        data: { passwordResetAttempts: { increment: 1 } },
      });
      throw invalidCode();
    }

    const password = await bcrypt.hash(dto.password, 12);
    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.user.updateMany({
        where: currentCode(),
        data: {
          password,
          passwordVersion: { increment: 1 },
          refreshTokenHash: null,
          passwordResetCodeHash: null,
          passwordResetExpiresAt: null,
          passwordResetAttempts: 0,
        },
      });
      if (consumed.count === 0) throw invalidCode();
      await tx.authSession.deleteMany({ where: { userId: user.id } });
    });
  }

  async refreshTokens(refreshToken: string) {
    try {
      const payload = await this.jwtService.verifyAsync<{
        sub: number;
        email: string;
        version?: number;
        sid?: string;
      }>(refreshToken, {
        secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });

      const user = await this.prisma.user.findUnique({
        where: {
          id: payload.sub,
        },
      });

      if (!user || (payload.version ?? 0) !== user.passwordVersion) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      const sessionId = payload.sid ?? randomUUID();
      const tokens = await this.generateTokens(user, sessionId);
      const refreshHash = refreshDigest(tokens.refreshToken);
      if (payload.sid) {
        const rotated = await this.prisma.authSession.updateMany({
          where: {
            id: sessionId,
            userId: user.id,
            passwordVersion: user.passwordVersion,
            refreshHash: refreshDigest(refreshToken),
            expiresAt: { gt: new Date() },
          },
          data: { refreshHash, expiresAt: sessionExpiry() },
        });
        if (rotated.count !== 1) throw new UnauthorizedException();
      } else {
        if (
          !user.refreshTokenHash ||
          !(await bcrypt.compare(refreshToken, user.refreshTokenHash))
        ) {
          throw new UnauthorizedException();
        }
        await this.prisma.$transaction(async (tx) => {
          const consumed = await tx.user.updateMany({
            where: {
              id: user.id,
              passwordVersion: user.passwordVersion,
              refreshTokenHash: user.refreshTokenHash,
            },
            data: { refreshTokenHash: null },
          });
          if (consumed.count !== 1) throw new UnauthorizedException();
          await tx.authSession.create({
            data: {
              id: sessionId,
              userId: user.id,
              passwordVersion: user.passwordVersion,
              refreshHash,
              expiresAt: sessionExpiry(),
            },
          });
        });
      }

      return tokens;
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async deleteAccount(
    identity: { id: number } | { email: string },
    password: string,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: identity,
      select: { id: true, password: true },
    });
    const valid = await bcrypt.compare(
      password,
      user?.password ?? missingAccountHash,
    );
    if (!user || !valid)
      throw new ForbiddenException('Identifiants incorrects.');

    // The foreign keys also remove verification codes, sessions and their data.
    const removed = await this.prisma.user.deleteMany({
      where: { id: user.id, password: user.password },
    });
    if (removed.count !== 1) {
      throw new ForbiddenException('Identifiants incorrects.');
    }
  }

  async logout(userId: number, sessionId?: string) {
    if (sessionId) {
      await this.prisma.authSession.deleteMany({
        where: { id: sessionId, userId },
      });
    } else {
      await this.prisma.user.update({
        where: { id: userId },
        data: { refreshTokenHash: null },
      });
    }

    return {
      message: 'Logged out successfully.',
    };
  }
}
