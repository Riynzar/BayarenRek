import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { Transporter } from 'nodemailer';

export interface SendMailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

// Service API ke SMTP via Nodemailer buat kirim email best-effort
/**
 * Purely env-driven Nodemailer wrapper (Mailpit locally, STARTTLS/SMTPS in prod).
 * Why best-effort: Email transport errors must never abort or fail core money mutations.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly fromAddress: string;

  // Inisialisasi transporter SMTP dari variabel env (Mailpit / SMTP prod)
  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('SMTP_HOST');
    const port = Number(this.configService.get<string>('SMTP_PORT') || 1025);
    const user = (this.configService.get<string>('SMTP_USER') || '').trim();
    const pass = (this.configService.get<string>('SMTP_PASS') || '').trim();
    this.fromAddress =
      this.configService.get<string>('SMTP_FROM') ||
      'BayarenRek! <noreply@bayarenrek.local>';

    if (!host) {
      this.transporter = null;
      return;
    }

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      ...(user && pass ? { auth: { user, pass } } : {}),
    });
  }

  // API ke SMTP untuk kirim email tanpa gagalkan transaksi utama
  async sendMail(input: SendMailInput): Promise<boolean> {
    if (!this.transporter) {
      return false;
    }

    try {
      await this.transporter.sendMail({
        from: this.fromAddress,
        to: input.to,
        subject: input.subject,
        text: input.text,
        html: input.html,
      });
      return true;
    } catch (err) {
      this.logger.warn(
        `Email dispatch failed for ${input.to}: ${(err as Error)?.message ?? 'unknown error'}`,
      );
      return false;
    }
  }
}
