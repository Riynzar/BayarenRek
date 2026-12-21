import { INestApplication } from '@nestjs/common';
import { Test, TestingModuleBuilder } from '@nestjs/testing';
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { MailService } from '../src/notifications/mail.service';
import { WebPushService } from '../src/notifications/web-push.service';
import { PrismaService } from '../src/prisma/prisma.service';

// Load local env and force Prisma to use DATABASE_URL_TEST during all E2E tests.
dotenv.config({ path: path.resolve(__dirname, '../.env') });

if (!process.env.DATABASE_URL_TEST) {
  throw new Error('DATABASE_URL_TEST must be set in apps/api/.env for E2E tests');
}

process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;
process.env.NODE_ENV = 'test';

export interface TestAppContext {
  app: INestApplication;
  prisma: PrismaService;
  uploadDir: string;
  mailMock: { sendMail: jest.Mock };
  webPushMock: { sendToUser: jest.Mock };
  close: () => Promise<void>;
}

/**
 * Minimal valid 1x1 PNG buffer (passes both MIME and magic-bytes checks).
 */
export const VALID_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

export async function createTestApp(
  customize?: (builder: TestingModuleBuilder) => TestingModuleBuilder,
): Promise<TestAppContext> {
  const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bayarenrek-test-uploads-'));
  process.env.UPLOAD_DIR = uploadDir;

  const mailMock = { sendMail: jest.fn().mockResolvedValue(true) };
  const webPushMock = { sendToUser: jest.fn().mockResolvedValue(true) };

  let builder = Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(MailService)
    .useValue(mailMock)
    .overrideProvider(WebPushService)
    .useValue(webPushMock);

  if (customize) {
    builder = customize(builder);
  }

  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();

  const prisma = app.get(PrismaService);

  return {
    app,
    prisma,
    uploadDir,
    mailMock,
    webPushMock,
    close: async () => {
      await truncateDatabase(prisma);
      await app.close();
      fs.rmSync(uploadDir, { recursive: true, force: true });
    },
  };
}

export async function truncateDatabase(prisma: PrismaService): Promise<void> {
  // Ordered deletion respects foreign keys without using raw SQL.
  await prisma.reminderLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.settlement.updateMany({ data: { offsetPairId: null } });
  await prisma.settlement.deleteMany();
  await prisma.expenseShare.deleteMany();
  await prisma.expenseItem.deleteMany();
  await prisma.expense.deleteMany();
  await prisma.event.deleteMany();
  await prisma.groupInvitation.deleteMany();
  await prisma.groupMember.deleteMany();
  await prisma.group.deleteMany();
  await prisma.friendship.deleteMany();
  await prisma.passwordResetCode.deleteMany();
  await prisma.emailVerificationCode.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();
}

export function extractLatestOtpFromMailMock(
  app: INestApplication,
  email: string,
): string {
  const mailService = app.get(MailService) as unknown as {
    sendMail: jest.Mock;
  };
  const targetEmail = email.trim().toLowerCase();
  const calls = [...mailService.sendMail.mock.calls].reverse();
  for (const [input] of calls) {
    if (
      typeof input?.to === 'string' &&
      input.to.toLowerCase() === targetEmail &&
      typeof input.text === 'string'
    ) {
      const match = input.text.match(/\b(\d{6})\b/);
      if (match) {
        return match[1];
      }
    }
  }
  throw new Error(`No 6-digit OTP email found in mailMock for ${email}`);
}

export interface AuthedAgent {
  agent: ReturnType<typeof request.agent>;
  user: {
    id: string;
    name: string;
    username: string;
    email: string;
  };
}

export async function createAuthedUser(
  app: INestApplication,
  data: { name: string; username: string; email: string; password?: string },
): Promise<AuthedAgent> {
  const agent = request.agent(app.getHttpServer());
  const otpRes = await agent.post('/auth/register/request-otp').send({
    name: data.name,
    username: data.username,
    email: data.email,
  });
  if (otpRes.status !== 200) {
    throw new Error(
      `Failed to request OTP for test user ${data.email}: ${otpRes.status} ${JSON.stringify(otpRes.body)}`,
    );
  }
  const otpCode = extractLatestOtpFromMailMock(app, data.email);

  const res = await agent.post('/auth/register').send({
    name: data.name,
    username: data.username,
    email: data.email,
    password: data.password ?? 'Password123!',
    otpCode,
  });
  if (res.status !== 201) {
    throw new Error(
      `Failed to register test user ${data.email}: ${res.status} ${JSON.stringify(res.body)}`,
    );
  }
  return { agent, user: res.body.user };
}

export async function inviteAndAcceptGroupMember(
  admin: AuthedAgent,
  target: AuthedAgent,
  groupId: string,
): Promise<void> {
  const res = await admin.agent
    .post(`/groups/${groupId}/members`)
    .send({ identifier: target.user.username });
  if (res.status !== 201) {
    throw new Error(
      `Failed to add/invite ${target.user.username}: ${res.status} ${JSON.stringify(res.body)}`,
    );
  }
  if (res.body.invitationPending && res.body.invitation?.id) {
    const acceptRes = await target.agent.patch(
      `/groups/invitations/${res.body.invitation.id}/accept`,
    );
    if (acceptRes.status !== 200) {
      throw new Error(
        `Failed to accept group invite for ${target.user.username}: ${acceptRes.status} ${JSON.stringify(acceptRes.body)}`,
      );
    }
  }
}
