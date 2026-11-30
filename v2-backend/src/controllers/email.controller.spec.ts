import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { EmailController } from './email.controller';
import { FirebaseAuthGuard } from '../guards/firebase-auth.guard';
import * as resendUtil from '../utils/resend';

describe('EmailController', () => {
  let controller: EmailController;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(resendUtil, 'sendEmail').mockResolvedValue('test-resend-id-123');
    controller = new EmailController();
  });

  it('requires FirebaseAuthGuard on EmailController', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, EmailController);
    expect(guards).toContain(FirebaseAuthGuard);
  });

  it('rejects email requests with missing or invalid to email', async () => {
    await expect(controller.sendEmail({ to: '', subject: 'Test' })).rejects.toThrow();
    await expect(controller.sendEmail({ to: 'invalid-address' })).rejects.toThrow();
  });

  it('rejects HTML/SVG/script attachments to prevent phishing/XSS payloads', async () => {
    const svgFile = {
      fieldname: 'attachments',
      originalname: 'payload.svg',
      encoding: '7bit',
      mimetype: 'image/svg+xml',
      size: 120,
      buffer: Buffer.from('<svg></svg>'),
    };

    await expect(
      controller.sendEmail({ to: 'client@example.com', subject: 'Hi' }, svgFile),
    ).rejects.toThrow(BadRequestException);

    await expect(
      controller.sendEmailBase64({
        to: 'client@example.com',
        attachmentBase64: Buffer.from('<script>alert(1)</script>').toString('base64'),
        attachmentFilename: 'evil.html',
        attachmentMimeType: 'text/html',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('sends email successfully with attachment', async () => {
    const file = {
      fieldname: 'attachments',
      originalname: 'agreement.pdf',
      encoding: '7bit',
      mimetype: 'application/pdf',
      size: 1024,
      buffer: Buffer.from('PDF content'),
    };

    const result = await controller.sendEmail(
      { to: 'client@example.com', subject: 'Your Tenancy Agreement' },
      file,
    );

    expect(result.success).toBe(true);
    expect(result.messageId).toBe('test-resend-id-123');
  });

  it('sends base64 email successfully', async () => {
    const body = {
      to: 'tenant@example.com',
      subject: 'Contract for Review',
      attachmentBase64: Buffer.from('sample pdf').toString('base64'),
      attachmentFilename: 'contract.pdf',
      attachmentMimeType: 'application/pdf',
    };

    const result = await controller.sendEmailBase64(body);
    expect(result.success).toBe(true);
    expect(result.messageId).toBe('test-resend-id-123');
  });
});
