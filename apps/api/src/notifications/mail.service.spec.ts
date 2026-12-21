import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';
import { MailService } from './mail.service';

jest.mock('nodemailer', () => ({
  __esModule: true,
  default: {
    createTransport: jest.fn(),
  },
}));

describe('MailService (unit)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns false when SMTP_HOST is not configured', async () => {
    const config = { get: () => '' } as unknown as ConfigService;
    const service = new MailService(config);

    const ok = await service.sendMail({
      to: 'andi@demo.com',
      subject: 'BayarenRek! Test',
      text: 'Halo rek',
    });
    expect(ok).toBe(false);
    expect(nodemailer.createTransport).not.toHaveBeenCalled();
  });

  it('sends mail with configured SMTP auth and handles transport errors gracefully', async () => {
    const sendMailMock = jest
      .fn()
      .mockResolvedValueOnce({ messageId: '1' })
      .mockRejectedValueOnce(new Error('SMTP unreachable'));
    (nodemailer.createTransport as jest.Mock).mockReturnValue({
      sendMail: sendMailMock,
    });

    const config = {
      get: (k: string) => {
        const map: Record<string, string> = {
          SMTP_HOST: 'smtp.example.com',
          SMTP_PORT: '465',
          SMTP_USER: 'user',
          SMTP_PASS: 'pass',
          SMTP_FROM: 'BayarenRek! <noreply@example.com>',
        };
        return map[k];
      },
    } as unknown as ConfigService;

    const service = new MailService(config);

    expect(
      await service.sendMail({
        to: 'andi@demo.com',
        subject: 'BayarenRek! Halo',
        text: 'Isi pesan',
      }),
    ).toBe(true);

    expect(
      await service.sendMail({
        to: 'andi@demo.com',
        subject: 'BayarenRek! Fail',
        text: 'Isi pesan',
      }),
    ).toBe(false);
  });
});
