import { Router, Request, Response, NextFunction } from 'express';
import * as searchController from '../controllers/searchController';
import * as bookingController from '../controllers/bookingController';

const bookingHits = new Map<string, number[]>();
const BOOKING_WINDOW_MS = 60_000;
const BOOKING_MAX_PER_WINDOW = 5;

function bookingRateLimit(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const recent = (bookingHits.get(ip) || []).filter((ts) => now - ts < BOOKING_WINDOW_MS);
  if (recent.length >= BOOKING_MAX_PER_WINDOW) {
    return res.status(429).json({ status: 'fail', message: 'Too many booking requests, try again shortly.' });
  }
  recent.push(now);
  bookingHits.set(ip, recent);
  if (bookingHits.size > 1000) {
    for (const [k, list] of bookingHits.entries()) {
      const kept = list.filter((ts) => now - ts < BOOKING_WINDOW_MS);
      if (kept.length === 0) bookingHits.delete(k);
      else bookingHits.set(k, kept);
    }
  }
  next();
}

const router = Router();

// Search endpoint (SSE)
router.post('/', searchController.searchProperties);

// Booking endpoint (rate-limited + validated)
router.post('/book-viewing', bookingRateLimit, bookingController.bookViewing);

export default router;
