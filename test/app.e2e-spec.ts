import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module.js';

describe('Finance API (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  }, 30_000);

  it('requires authentication for GET /api/v1/accounts', () => {
    return request(app.getHttpServer()).get('/api/v1/accounts').expect(401);
  });

  afterAll(async () => {
    await app?.close();
  }, 15_000);
});
