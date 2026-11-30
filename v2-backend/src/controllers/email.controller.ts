import {
  Controller,
  Post,
  Body,
  UseInterceptors,
  UploadedFile,
  Logger,
  HttpCode,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { ApiTags, ApiOperation, ApiResponse, ApiConsumes, ApiBearerAuth } from '@nestjs/swagger';
import { FirebaseAuthGuard } from '../guards/firebase-auth.guard';
import { SendEmailBase64Dto, SendEmailDto } from '../dto/email.dto';
import { sendEmail } from '../utils/resend';

const BLOCKED_ATTACHMENT_MIMES = new Set([
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'application/javascript',
  'text/javascript',
  'application/x-msdownload',
  'application/x-sh',
]);

const BLOCKED_ATTACHMENT_EXTS = /\.(html?|svg|js|mjs|cjs|exe|bat|cmd|sh|ps1)$/i;

function assertSafeAttachment(filename?: string, mimetype?: string) {
  const mime = (mimetype || '').split(';')[0].trim().toLowerCase();
  if (mime && BLOCKED_ATTACHMENT_MIMES.has(mime)) {
    throw new BadRequestException(`Disallowed attachment type: ${mime}`);
  }
  if (filename && BLOCKED_ATTACHMENT_EXTS.test(filename.trim())) {
    throw new BadRequestException(`Disallowed attachment filename: ${filename}`);
  }
}

export interface MulterFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

@ApiTags('Email')
@Controller('email')
@UseGuards(FirebaseAuthGuard)
@ApiBearerAuth('bearer')
@Throttle({ default: { limit: 15, ttl: 60000 } })
export class EmailController {
  private readonly logger = new Logger(EmailController.name);

  @Post('send')
  @UseInterceptors(FileInterceptor('attachments', {
    limits: { fileSize: 25 * 1024 * 1024 }, // 25MB attachment limit
  }))
  @HttpCode(200)
  @ApiOperation({ summary: 'Send an email with optional multipart attachment via Resend' })
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiResponse({ status: 200, description: 'Email sent successfully' })
  async sendEmail(
    @Body() body: SendEmailDto,
    @UploadedFile() file?: MulterFile,
  ) {
    const to = body.to;
    const rawSubject = body.subject || 'Notification from Proptii';
    const subject = rawSubject.replace(/[\r\n]+/g, ' ').trim() || 'Notification from Proptii';
    const html = body.html || '<p>You have received a new message from Proptii.</p>';

    if (!to || typeof to !== 'string' || !to.includes('@')) {
      throw new BadRequestException('Recipient email (to) is required and must be valid');
    }

    let attachments: any[] | undefined;
    if (file && file.buffer) {
      assertSafeAttachment(file.originalname, file.mimetype);
      attachments = [{
        filename: file.originalname || 'attachment.pdf',
        content: file.buffer.toString('base64'),
        content_type: file.mimetype || 'application/pdf',
      }];
    }

    try {
      const id = await sendEmail({
        to: to.toLowerCase().trim(),
        subject,
        html,
        attachments,
      });

      this.logger.log(`Email sent successfully to ${to} [${id}]`);
      return { success: true, messageId: id };
    } catch (err: any) {
      this.logger.error(`Failed to send email to ${to}: ${err?.message || err}`);
      return { success: false, error: err?.message || 'Failed to send email' };
    }
  }

  @Post('send-base64')
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 25 * 1024 * 1024 },
  }))
  @HttpCode(200)
  @ApiOperation({ summary: 'Send an email with base64 attachment via Resend' })
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiResponse({ status: 200, description: 'Email sent successfully' })
  async sendEmailBase64(
    @Body() body: SendEmailBase64Dto,
    @UploadedFile() file?: MulterFile,
  ) {
    const to = body.to;
    const rawSubject = body.subject || 'Contract for Review';
    const subject = rawSubject.replace(/[\r\n]+/g, ' ').trim() || 'Contract for Review';
    const html = body.html || '<p>Please find attached your contract for review.</p>';

    if (!to || typeof to !== 'string' || !to.includes('@')) {
      throw new BadRequestException('Recipient email (to) is required and must be valid');
    }

    let attachments: any[] | undefined;

    if (file && file.buffer) {
      const filename = file.originalname || body.attachmentFilename || 'contract.pdf';
      const mime = file.mimetype || body.attachmentMimeType || 'application/pdf';
      assertSafeAttachment(filename, mime);
      attachments = [{
        filename,
        content: file.buffer.toString('base64'),
        content_type: mime,
      }];
    } else if (body.attachmentBase64) {
      const filename = body.attachmentFilename || 'contract.pdf';
      const mime = body.attachmentMimeType || 'application/pdf';
      assertSafeAttachment(filename, mime);
      attachments = [{
        filename,
        content: body.attachmentBase64,
        content_type: mime,
      }];
    }

    try {
      const id = await sendEmail({
        to: to.toLowerCase().trim(),
        subject,
        html,
        attachments,
      });

      this.logger.log(`Base64 email sent successfully to ${to} [${id}]`);
      return { success: true, messageId: id };
    } catch (err: any) {
      this.logger.error(`Failed to send base64 email to ${to}: ${err?.message || err}`);
      return { success: false, error: err?.message || 'Failed to send email' };
    }
  }
}
