import * as fs from 'fs';
import * as path from 'path';
import request from 'supertest';
import {
  createAuthedUser,
  createTestApp,
  TestAppContext,
  truncateDatabase,
  VALID_PNG_BUFFER,
} from './test-app.helper';

describe('Phase 8 E2E — Receipt Auto-Scan', () => {
  let ctx: TestAppContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await truncateDatabase(ctx.prisma);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('validates auth (401), file type/magic bytes (400), file size (413), and returns normalized items on valid PNG', async () => {
    const { agent } = await createAuthedUser(ctx.app, {
      name: 'Andi',
      username: 'andi',
      email: 'andi@example.com',
    });

    // No auth -> 401
    const noAuth = await request(ctx.app.getHttpServer())
      .post('/expenses/scan-receipt')
      .attach('receipt', VALID_PNG_BUFFER, {
        filename: 'struk.png',
        contentType: 'image/png',
      });
    expect(noAuth.status).toBe(401);

    // Invalid file -> 400
    const badFile = await agent
      .post('/expenses/scan-receipt')
      .attach('receipt', Buffer.from('plain text'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });
    expect(badFile.status).toBe(400);

    // Oversized > 2MB -> 413
    const huge = await agent
      .post('/expenses/scan-receipt')
      .attach('receipt', Buffer.alloc(2 * 1024 * 1024 + 50), {
        filename: 'big.png',
        contentType: 'image/png',
      });
    expect(huge.status).toBe(413);

    // Valid PNG -> 201 with normalized items & temp file cleaned up
    const ok = await agent
      .post('/expenses/scan-receipt')
      .attach('receipt', VALID_PNG_BUFFER, {
        filename: 'struk.png',
        contentType: 'image/png',
      });
    expect(ok.status).toBe(201);
    expect(Array.isArray(ok.body.items)).toBe(true);
    expect(ok.body.items.length).toBeGreaterThan(0);
    expect(typeof ok.body.totalAmount).toBe('number');

    const receiptsDir = path.join(ctx.uploadDir, 'receipts');
    const leftover = fs.existsSync(receiptsDir)
      ? fs.readdirSync(receiptsDir)
      : [];
    expect(leftover).toHaveLength(0);
  });
});
