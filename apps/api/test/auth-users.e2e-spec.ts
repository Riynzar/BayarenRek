import * as fs from 'fs';
import * as path from 'path';
import request from 'supertest';
import {
  createAuthedUser,
  createTestApp,
  extractLatestOtpFromMailMock,
  TestAppContext,
  truncateDatabase,
  VALID_PNG_BUFFER,
} from './test-app.helper';

describe('Phase 3 E2E — Auth, Origin Guard, Users & Avatar Uploads', () => {
  let ctx: TestAppContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await truncateDatabase(ctx.prisma);
    ctx.mailMock.sendMail.mockReset();
    ctx.mailMock.sendMail.mockResolvedValue(true);
  });

  afterAll(async () => {
    await ctx.close();
  });

  describe('Auth lifecycle & cookie flags', () => {
    it('sends email OTP, registers a user, sets httpOnly cookies with Path=/auth on refresh, and returns safe profile on GET /auth/me', async () => {
      const agent = request.agent(ctx.app.getHttpServer());

      const otpRes = await agent.post('/auth/register/request-otp').send({
        name: '<b>Andi Pratama</b>',
        username: 'andi_test',
        email: 'andi@example.com',
      });
      expect(otpRes.status).toBe(200);
      expect(otpRes.body.email).toBe('andi@example.com');
      expect(otpRes.body.cooldownSeconds).toBe(60);
      expect(ctx.mailMock.sendMail).toHaveBeenCalledTimes(1);

      const otpCode = extractLatestOtpFromMailMock(ctx.app, 'andi@example.com');
      expect(otpCode).toMatch(/^\d{6}$/);

      const registerRes = await agent.post('/auth/register').send({
        name: '<b>Andi Pratama</b>',
        username: 'andi_test',
        email: 'andi@example.com',
        password: 'Password123',
        otpCode,
      });

      expect(registerRes.status).toBe(201);
      expect(registerRes.body.user.name).toBe('Andi Pratama');
      expect(registerRes.body.user.passwordHash).toBeUndefined();

      const setCookies = registerRes.headers['set-cookie'] as unknown as string[];
      expect(setCookies.some((c) => c.includes('access_token=') && c.includes('HttpOnly'))).toBe(true);
      expect(
        setCookies.some(
          (c) =>
            c.includes('refresh_token=') &&
            c.includes('HttpOnly') &&
            c.includes('Path=/auth'),
        ),
      ).toBe(true);

      const meRes = await agent.get('/auth/me');
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.email).toBe('andi@example.com');
      expect(meRes.body.user.passwordHash).toBeUndefined();
    });

    it('enforces email OTP verification rules (cooldown, wrong code lockout, expiry, SMTP failure cleanup)', async () => {
      const server = ctx.app.getHttpServer();

      // 1. Cannot register without requesting OTP first
      const noOtpRes = await request(server).post('/auth/register').send({
        name: 'Budi',
        username: 'budi_otp',
        email: 'budi.otp@example.com',
        password: 'Password123',
        otpCode: '123456',
      });
      expect(noOtpRes.status).toBe(400);

      // 2. If SMTP fails, returns 503 and deletes pending OTP so user is not locked in cooldown
      ctx.mailMock.sendMail.mockResolvedValueOnce(false);
      const smtpFailRes = await request(server)
        .post('/auth/register/request-otp')
        .send({
          name: 'Budi',
          username: 'budi_otp',
          email: 'budi.otp@example.com',
        });
      expect(smtpFailRes.status).toBe(503);

      // 3. Immediately retrying after SMTP failure succeeds (no cooldown penalty)
      const otpRes = await request(server)
        .post('/auth/register/request-otp')
        .send({
          name: 'Budi',
          username: 'budi_otp',
          email: 'budi.otp@example.com',
        });
      expect(otpRes.status).toBe(200);
      const realCode = extractLatestOtpFromMailMock(ctx.app, 'budi.otp@example.com');

      // 4. Requesting again within 60s returns 429 cooldown
      const cooldownRes = await request(server)
        .post('/auth/register/request-otp')
        .send({
          name: 'Budi',
          username: 'budi_otp',
          email: 'budi.otp@example.com',
        });
      expect(cooldownRes.status).toBe(429);

      // 5. Wrong code increments attempts and locks out after 5 tries
      const wrongCode = realCode === '000000' ? '999999' : '000000';
      for (let i = 0; i < 5; i += 1) {
        const badTry = await request(server).post('/auth/register').send({
          name: 'Budi',
          username: 'budi_otp',
          email: 'budi.otp@example.com',
          password: 'Password123',
          otpCode: wrongCode,
        });
        expect(badTry.status).toBe(400);
      }

      // Even the real code is rejected once attempt limit is reached
      const lockedRes = await request(server).post('/auth/register').send({
        name: 'Budi',
        username: 'budi_otp',
        email: 'budi.otp@example.com',
        password: 'Password123',
        otpCode: realCode,
      });
      expect(lockedRes.status).toBe(400);

      // 6. Expired OTP is rejected cleanly
      await ctx.prisma.emailVerificationCode.updateMany({
        where: { email: 'budi.otp@example.com' },
        data: {
          attempts: 0,
          createdAt: new Date(Date.now() - 120_000),
          expiresAt: new Date(Date.now() - 1_000),
        },
      });
      const expiredRes = await request(server).post('/auth/register').send({
        name: 'Budi',
        username: 'budi_otp',
        email: 'budi.otp@example.com',
        password: 'Password123',
        otpCode: realCode,
      });
      expect(expiredRes.status).toBe(400);

      // 7. After cooldown has elapsed, requesting a fresh OTP works and completes registration
      const freshOtpRes = await request(server)
        .post('/auth/register/request-otp')
        .send({
          name: 'Budi',
          username: 'budi_otp',
          email: 'budi.otp@example.com',
        });
      expect(freshOtpRes.status).toBe(200);
      const freshCode = extractLatestOtpFromMailMock(ctx.app, 'budi.otp@example.com');

      const finalReg = await request(server).post('/auth/register').send({
        name: 'Budi',
        username: 'budi_otp',
        email: 'budi.otp@example.com',
        password: 'Password123',
        otpCode: freshCode,
      });
      expect(finalReg.status).toBe(201);
    });

    it('rejects invalid registration input (400) and duplicate email/username (409)', async () => {
      const server = ctx.app.getHttpServer();

      const badPasswordRes = await request(server).post('/auth/register').send({
        name: 'Andi',
        username: 'andi1',
        email: 'andi@example.com',
        password: 'onlyletters',
        otpCode: '123456',
      });
      expect(badPasswordRes.status).toBe(400);
      expect(badPasswordRes.body).toHaveProperty('statusCode', 400);

      const badUsernameRes = await request(server).post('/auth/register').send({
        name: 'Andi',
        username: 'BAD-NAME!',
        email: 'andi@example.com',
        password: 'Password123',
        otpCode: '123456',
      });
      expect(badUsernameRes.status).toBe(400);

      const badOtpFormatRes = await request(server).post('/auth/register').send({
        name: 'Andi',
        username: 'andi1',
        email: 'andi@example.com',
        password: 'Password123',
        otpCode: 'abc',
      });
      expect(badOtpFormatRes.status).toBe(400);

      await createAuthedUser(ctx.app, {
        name: 'Andi',
        username: 'andi',
        email: 'andi@example.com',
      });

      const dupOtpEmailRes = await request(server)
        .post('/auth/register/request-otp')
        .send({
          name: 'Other',
          username: 'other_user',
          email: 'andi@example.com',
        });
      expect(dupOtpEmailRes.status).toBe(409);

      const dupOtpUserRes = await request(server)
        .post('/auth/register/request-otp')
        .send({
          name: 'Other',
          username: 'andi',
          email: 'other@example.com',
        });
      expect(dupOtpUserRes.status).toBe(409);

      const dupOtpNameRes = await request(server)
        .post('/auth/register/request-otp')
        .send({
          name: '  aNdI  ',
          username: 'other_user',
          email: 'other@example.com',
        });
      expect(dupOtpNameRes.status).toBe(409);

      const dupEmailRes = await request(server).post('/auth/register').send({
        name: 'Other',
        username: 'other_user',
        email: 'andi@example.com',
        password: 'Password123',
        otpCode: '123456',
      });
      expect(dupEmailRes.status).toBe(409);

      const dupUserRes = await request(server).post('/auth/register').send({
        name: 'Other',
        username: 'andi',
        email: 'other@example.com',
        password: 'Password123',
        otpCode: '123456',
      });
      expect(dupUserRes.status).toBe(409);

      const dupNameRes = await request(server).post('/auth/register').send({
        name: 'ANDI',
        username: 'other_user',
        email: 'other@example.com',
        password: 'Password123',
        otpCode: '123456',
      });
      expect(dupNameRes.status).toBe(409);
    });

    it('returns 401 when accessing /auth/me without a token', async () => {
      const res = await request(ctx.app.getHttpServer()).get('/auth/me');
      expect(res.status).toBe(401);
    });

    it('logs in with valid credentials, rejects wrong password, and logs out cleanly', async () => {
      await createAuthedUser(ctx.app, {
        name: 'Andi',
        username: 'andi',
        email: 'andi@example.com',
      });

      const wrongRes = await request(ctx.app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'andi@example.com', password: 'WrongPassword1' });
      expect(wrongRes.status).toBe(401);

      const agent = request.agent(ctx.app.getHttpServer());
      const loginRes = await agent
        .post('/auth/login')
        .send({ email: 'andi@example.com', password: 'Password123!' });
      expect(loginRes.status).toBe(200);

      const logoutRes = await agent.post('/auth/logout');
      expect(logoutRes.status).toBe(200);

      // Login using username (with optional @ prefix and mixed case) works identically
      const usernameLoginRes = await agent
        .post('/auth/login')
        .send({ identifier: '@ANDI', password: 'Password123!' });
      expect(usernameLoginRes.status).toBe(200);
      expect(usernameLoginRes.body.user.username).toBe('andi');

      const logoutAgain = await agent.post('/auth/logout');
      expect(logoutAgain.status).toBe(200);

      const meAfterLogout = await agent.get('/auth/me');
      expect(meAfterLogout.status).toBe(401);
    });

    it('supports forgot-password OTP reset (by username or email) and revokes old sessions', async () => {
      const server = ctx.app.getHttpServer();
      const created = await createAuthedUser(ctx.app, {
        name: 'Andi',
        username: 'andi_reset',
        email: 'andi.reset@example.com',
      });

      // Capture existing refresh cookie to verify it is revoked after password reset
      const loginBefore = await request(server)
        .post('/auth/login')
        .send({ identifier: 'andi_reset', password: 'Password123!' });
      expect(loginBefore.status).toBe(200);
      const oldRefreshCookie = (loginBefore.headers['set-cookie'] as unknown as string[])
        .find((c) => c.startsWith('refresh_token='))!
        .split(';')[0];

      ctx.mailMock.sendMail.mockClear();

      // Unknown identifier returns generic 200 without sending email (anti-enumeration)
      const unknownReq = await request(server)
        .post('/auth/forgot-password/request-otp')
        .send({ identifier: 'tidak_ada_user' });
      expect(unknownReq.status).toBe(200);
      expect(ctx.mailMock.sendMail).not.toHaveBeenCalled();

      // Request reset OTP using username -> sends 6-digit code to registered email
      const resetReq = await request(server)
        .post('/auth/forgot-password/request-otp')
        .send({ identifier: 'andi_reset' });
      expect(resetReq.status).toBe(200);
      expect(ctx.mailMock.sendMail).toHaveBeenCalledTimes(1);

      const resetCode = extractLatestOtpFromMailMock(
        ctx.app,
        'andi.reset@example.com',
      );
      expect(resetCode).toMatch(/^\d{6}$/);

      // Cooldown enforced within 60s (429)
      const cooldownRes = await request(server)
        .post('/auth/forgot-password/request-otp')
        .send({ identifier: 'andi.reset@example.com' });
      expect(cooldownRes.status).toBe(429);

      // Wrong OTP rejected (400)
      const wrongCode = resetCode === '000000' ? '999999' : '000000';
      const badOtpRes = await request(server)
        .post('/auth/forgot-password/reset')
        .send({
          identifier: 'andi_reset',
          otpCode: wrongCode,
          newPassword: 'NewPassword99!',
        });
      expect(badOtpRes.status).toBe(400);

      // Correct OTP resets password cleanly (200)
      const okReset = await request(server)
        .post('/auth/forgot-password/reset')
        .send({
          identifier: '@ANDI_RESET',
          otpCode: resetCode,
          newPassword: 'NewPassword99!',
        });
      expect(okReset.status).toBe(200);

      // Reusing consumed OTP fails (400)
      const reuseOtp = await request(server)
        .post('/auth/forgot-password/reset')
        .send({
          identifier: 'andi_reset',
          otpCode: resetCode,
          newPassword: 'AnotherPass88!',
        });
      expect(reuseOtp.status).toBe(400);

      // Old refresh token was revoked during password reset (401)
      const staleRefresh = await request(server)
        .post('/auth/refresh')
        .set('Cookie', oldRefreshCookie);
      expect(staleRefresh.status).toBe(401);

      // Old password no longer works (401), new password logs in via username (200)
      const oldPwdLogin = await request(server)
        .post('/auth/login')
        .send({ identifier: created.user.username, password: 'Password123!' });
      expect(oldPwdLogin.status).toBe(401);

      const newPwdLogin = await request(server)
        .post('/auth/login')
        .send({ identifier: created.user.username, password: 'NewPassword99!' });
      expect(newPwdLogin.status).toBe(200);
    });

    it('rotates refresh token and revokes entire family on reuse detection', async () => {
      const server = ctx.app.getHttpServer();

      // 1. Request OTP, register, and capture the first refresh token cookie
      await request(server).post('/auth/register/request-otp').send({
        name: 'Andi',
        username: 'andi',
        email: 'andi@example.com',
      });
      const otpCode = extractLatestOtpFromMailMock(ctx.app, 'andi@example.com');

      const regRes = await request(server).post('/auth/register').send({
        name: 'Andi',
        username: 'andi',
        email: 'andi@example.com',
        password: 'Password123!',
        otpCode,
      });
      const initialCookies = regRes.headers['set-cookie'] as unknown as string[];
      const oldRefreshCookie = initialCookies
        .find((c) => c.startsWith('refresh_token='))!
        .split(';')[0];

      // 2. Refresh once -> receives rotated token
      const firstRefreshRes = await request(server)
        .post('/auth/refresh')
        .set('Cookie', oldRefreshCookie);
      expect(firstRefreshRes.status).toBe(200);

      const rotatedCookies = firstRefreshRes.headers['set-cookie'] as unknown as string[];
      const newRefreshCookie = rotatedCookies
        .find((c) => c.startsWith('refresh_token='))!
        .split(';')[0];
      expect(newRefreshCookie).not.toBe(oldRefreshCookie);

      // 3. Replaying old rotated refresh token triggers reuse detection (401)
      const reuseRes = await request(server)
        .post('/auth/refresh')
        .set('Cookie', oldRefreshCookie);
      expect(reuseRes.status).toBe(401);

      // 4. The newer token in the same family must now ALSO be revoked!
      const revokedFamilyRes = await request(server)
        .post('/auth/refresh')
        .set('Cookie', newRefreshCookie);
      expect(revokedFamilyRes.status).toBe(401);
    });
  });

  describe('Origin guard (CSRF protection)', () => {
    it('rejects non-GET request with disallowed Origin (403) and allows matching WEB_ORIGIN', async () => {
      const { agent } = await createAuthedUser(ctx.app, {
        name: 'Andi',
        username: 'andi',
        email: 'andi@example.com',
      });

      const evilRes = await agent
        .patch('/users/me')
        .set('Origin', 'https://evil.example')
        .send({ name: 'Hacked' });
      expect(evilRes.status).toBe(403);

      const okRes = await agent
        .patch('/users/me')
        .set('Origin', 'http://localhost:3000')
        .send({ name: 'Andi Updated' });
      expect(okRes.status).toBe(200);
      expect(okRes.body.user.name).toBe('Andi Updated');
    });
  });

  describe('Users search, profile update & avatar upload', () => {
    it('returns only id, name, username, avatarPath for non-friends in search', async () => {
      const { agent } = await createAuthedUser(ctx.app, {
        name: 'Andi',
        username: 'andi',
        email: 'andi@example.com',
      });
      await createAuthedUser(ctx.app, {
        name: 'Abdul',
        username: 'abdul',
        email: 'abdul@example.com',
      });

      const res = await agent.get('/users/search?q=abdul&page=1&limit=10');
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(Object.keys(res.body.data[0]).sort()).toEqual([
        'avatarPath',
        'id',
        'name',
        'username',
      ]);
      expect(res.body.data[0].email).toBeUndefined();
      expect(res.body.meta).toEqual({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      });

      // Leading @ prefix and display-name partial match also work without leaking email
      await createAuthedUser(ctx.app, {
        name: 'Budi Santoso',
        username: 'mas_santoso',
        email: 'santoso@example.com',
      });
      const atRes = await agent.get('/users/search?q=%40abdul');
      expect(atRes.status).toBe(200);
      expect(atRes.body.data).toHaveLength(1);
      expect(atRes.body.data[0].username).toBe('abdul');

      const nameRes = await agent.get('/users/search?q=Budi');
      expect(nameRes.status).toBe(200);
      expect(nameRes.body.data).toHaveLength(1);
      expect(nameRes.body.data[0].username).toBe('mas_santoso');
      expect(nameRes.body.data[0].email).toBeUndefined();
    });

    it('handles avatar upload validation (201/200 valid, 401 no auth, 400 non-image, 413 >2MB) and protected streaming', async () => {
      const { agent, user } = await createAuthedUser(ctx.app, {
        name: 'Andi',
        username: 'andi',
        email: 'andi@example.com',
      });

      // Unauthenticated upload -> 401
      const noAuthRes = await request(ctx.app.getHttpServer())
        .post('/users/me/avatar')
        .attach('avatar', VALID_PNG_BUFFER, {
          filename: 'pic.png',
          contentType: 'image/png',
        });
      expect(noAuthRes.status).toBe(401);

      // Spoofed image (plain text pretending to be jpg) -> 400 and file deleted from disk
      const badImageRes = await agent
        .post('/users/me/avatar')
        .attach('avatar', Buffer.from('not-an-image'), {
          filename: 'fake.jpg',
          contentType: 'image/jpeg',
        });
      expect(badImageRes.status).toBe(400);
      const avatarsDir = path.join(ctx.uploadDir, 'avatars');
      const remainingAfterBad = fs.existsSync(avatarsDir)
        ? fs.readdirSync(avatarsDir)
        : [];
      expect(remainingAfterBad).toHaveLength(0);

      // Oversized file (>2MB) -> 413
      const hugeBuffer = Buffer.alloc(2 * 1024 * 1024 + 100, 0x00);
      const hugeRes = await agent
        .post('/users/me/avatar')
        .attach('avatar', hugeBuffer, {
          filename: 'huge.png',
          contentType: 'image/png',
        });
      expect(hugeRes.status).toBe(413);

      // Valid PNG -> 201 and streamable with auth, 401 without auth
      const okRes = await agent
        .post('/users/me/avatar')
        .attach('avatar', VALID_PNG_BUFFER, {
          filename: 'avatar.png',
          contentType: 'image/png',
        });
      expect(okRes.status).toBe(201);
      expect(okRes.body.user.avatarPath).toMatch(/^avatars\/.+\.png$/);

      const noAuthStream = await request(ctx.app.getHttpServer()).get(
        `/files/avatars/${user.id}`,
      );
      expect(noAuthStream.status).toBe(401);

      const authedStream = await agent.get(`/files/avatars/${user.id}`);
      expect(authedStream.status).toBe(200);
      expect(authedStream.headers['content-type']).toBe('image/png');
    });
  });
});
