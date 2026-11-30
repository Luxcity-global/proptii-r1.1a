import { timingSafeEqual } from 'crypto';
import { Request, Response, NextFunction, RequestHandler } from 'express';
import { z } from 'zod';
import { EmailService } from '../../infrastructure/EmailService';

const emailService = new EmailService();

const bookViewingSchema = z.object({
  agentEmail: z.string().trim().email().max(254),
  userName: z.string().trim().min(1).max(120),
  userEmail: z.string().trim().email().max(254),
  propertyName: z.string().trim().min(1).max(200),
  propertyUrl: z
    .string()
    .trim()
    .url()
    .max(2048)
    .refine((val) => {
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    }, 'propertyUrl must use http or https'),
  preferredDate: z.string().trim().min(1).max(100),
  message: z.string().trim().max(2000).optional(),
});

function hasValidServiceKey(req: Request): boolean {
  const configured = (process.env.BOOKING_SERVICE_KEY || '').trim();
  if (!configured) return false;
  const provided = String(
    req.headers['x-service-key'] ||
      req.headers.authorization?.replace(/^Bearer\s+/i, '') ||
      '',
  ).trim();
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(configured);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const bookViewing: RequestHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (process.env.NODE_ENV === 'production' && !hasValidServiceKey(req)) {
      return res.status(401).json({
        status: 'fail',
        message: 'Unauthorized booking request',
      });
    }

    const parsed = bookViewingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        status: 'fail',
        message: 'Missing or invalid booking details',
      });
    }

    const {
      agentEmail,
      userName,
      userEmail,
      propertyName,
      propertyUrl,
      preferredDate,
      message,
    } = parsed.data;

    console.log(`[Booking] Received request for ${propertyName} from ${userName} to ${agentEmail}`);

    await emailService.sendViewingRequest(agentEmail, {
      userName,
      userEmail,
      propertyName,
      propertyUrl,
      preferredDate,
      message,
    });

    res.status(200).json({
      status: 'success',
      message: 'Viewing request sent to agent',
    });
  } catch (err) {
    console.error('[Booking] Controller error:', err);
    next(err);
  }
};
