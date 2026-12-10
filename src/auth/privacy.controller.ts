import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { isEmail } from 'class-validator';
import type { Response } from 'express';
import { AuthService } from './auth.service.js';
import {
  deletionComplete,
  deletionPage,
  privacyPage,
} from './privacy.pages.js';

@ApiExcludeController()
@Controller()
export class PrivacyController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Get('privacy')
  policy(@Res() response: Response) {
    return this.sendPage(response, privacyPage(this.contact()));
  }

  @Get('delete-account')
  form(@Res() response: Response) {
    return this.sendPage(response, deletionPage(this.contact()));
  }

  @Post('delete-account')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async submit(
    @Body() body: Record<string, unknown>,
    @Res() response: Response,
  ) {
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const password = body?.password;
    const contact = this.contact();
    if (
      email.length > 191 ||
      !isEmail(email) ||
      typeof password !== 'string' ||
      !password ||
      password.length > 1024 ||
      body.confirmation !== 'yes'
    ) {
      return this.sendPage(
        response,
        deletionPage(
          contact,
          'Renseignez vos identifiants et confirmez la suppression.',
        ),
        HttpStatus.BAD_REQUEST,
      );
    }

    try {
      await this.auth.deleteAccount({ email }, password);
    } catch (error) {
      if (!(error instanceof ForbiddenException)) throw error;
      return this.sendPage(
        response,
        deletionPage(contact, 'Adresse e-mail ou mot de passe incorrect.'),
        HttpStatus.FORBIDDEN,
      );
    }
    return this.sendPage(response, deletionComplete());
  }

  private contact(): string {
    const email =
      this.config.get<string>('PRIVACY_CONTACT_EMAIL')?.trim() ||
      this.config.get<string>('MAIL_FROM')?.trim();
    if (!email || !isEmail(email)) return '';
    const label = email
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
    return `<a href="mailto:${encodeURIComponent(email)}">${label}</a>`;
  }

  private sendPage(response: Response, page: string, status = HttpStatus.OK) {
    return response
      .status(status)
      .set({
        'Cache-Control': 'no-store',
        'Content-Security-Policy':
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
      })
      .type('html')
      .send(page);
  }
}
