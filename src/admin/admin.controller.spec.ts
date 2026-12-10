import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { hash } from 'bcrypt';
import request from 'supertest';
import { PrismaService } from '../prisma/prisma.service.js';
import { AdminController } from './admin.controller.js';

describe('Tableau de bord administrateur', () => {
  let app: INestApplication;
  let storedHash: string | undefined;
  let databaseReads = 0;
  let offset = 0;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 30 }])],
      controllers: [AdminController],
      providers: [
        { provide: ConfigService, useValue: { get: () => storedHash } },
        {
          provide: PrismaService,
          useValue: {
            $transaction: (run: (tx: unknown) => unknown) => {
              databaseReads++;
              return run({
                user: {
                  count: async () => 26,
                  findMany: async ({ skip }: { skip: number }) => {
                    offset = skip;
                    return [
                      {
                        firstName: '<script>Test</script>',
                        lastName: null,
                        email: 'test@example.test',
                        emailVerified: true,
                        createdAt: new Date('2026-12-10T12:00:00Z'),
                      },
                    ];
                  },
                },
              });
            },
          },
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.enableCors({ origin: true, credentials: true });
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('masque la route si aucun hachage est configuré', async () => {
    storedHash = undefined;
    await request(app.getHttpServer()).get('/api/v1/admin').expect(404);
    expect(databaseReads).toBe(0);
  });

  it('refuse une session ordinaire et un mot de passe incorrect avant de lire la base', async () => {
    storedHash = await hash('admin-fixture', 4);
    const dashboard = () => request(app.getHttpServer()).get('/api/v1/admin');
    await dashboard()
      .set('Authorization', 'Bearer session-finance')
      .expect(401)
      .expect('WWW-Authenticate', /^Basic /);
    await dashboard().auth('admin', 'incorrect').expect(401);
    expect(databaseReads).toBe(0);
  });

  it('affiche la page autorisée sans cache ni accès interorigine et échappe les noms saisis', async () => {
    storedHash = await hash('admin-fixture', 4);
    const response = await request(app.getHttpServer())
      .get('/api/v1/admin?page=2')
      .set('Origin', 'https://other.example.test')
      .auth('admin', 'admin-fixture')
      .expect(200)
      .expect('Content-Type', /html/)
      .expect('Cache-Control', 'no-store');
    expect(offset).toBe(25);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
    expect(response.text).toContain('Page 2 sur 2');
    expect(response.text).toContain('test@example.test');
    expect(response.text).toContain('&lt;script&gt;Test&lt;/script&gt;');
    expect(response.text).not.toContain('<script>');
  });
});
