import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

/** Paths to skip logging (noisy keep-alive pings) */
const SKIP_PATHS = new Set(['/health', '/ping', '/api/health', '/api/ping']);

const SENSITIVE_KEY_PATTERN =
  /^(password|passcode|token|idToken|accessToken|refreshToken|authorization|cookie|secret|email|phone|phoneNumber|dob|dateOfBirth|passport|nin|bankAccount|sortCode|iban|signatureData|dataUrl|base64Data)$/i;

function redactObject(value: unknown, depth = 0): unknown {
  if (depth > 3 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.slice(0, 10).map((item) => redactObject(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEY_PATTERN.test(k) ? '[REDACTED]' : redactObject(v, depth + 1);
    }
    return out;
  }
  return value;
}

function redactUrl(url: string): string {
  return url.replace(/([?&](?:token|code|secret|auth)=)[^&]+/gi, '$1[REDACTED]');
}

/** Truncate large bodies cleanly with sensitive/PII fields redacted */
function summarise(body: unknown, maxLen = 300): string {
  if (!body || (typeof body === 'object' && Object.keys(body as object).length === 0)) {
    return '(empty)';
  }
  try {
    const raw = JSON.stringify(redactObject(body));
    return raw.length > maxLen ? raw.slice(0, maxLen) + '…' : raw;
  } catch {
    return '[unserializable body]';
  }
}

@Injectable()
export class LoggingMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction): void {
    if (SKIP_PATHS.has(req.path)) {
      next();
      return;
    }

    // Prevent browsers and CDNs from caching API responses — stale cached data
    // (especially 304 Not Modified) causes GET /tenants and /properties to return
    // empty results even after a successful write.
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Surrogate-Control', 'no-store');

    const correlationId = (req as any).correlationId || (req.headers['x-correlation-id'] as string) || 'none';
    const { method, originalUrl, ip } = req;
    const safeUrl = redactUrl(originalUrl);
    const userAgent = req.headers['user-agent'] ?? '—';
    const start = Date.now();

    // ── REQUEST ──────────────────────────────────────────────────────────────
    this.logger.log(
      `[${correlationId}] → ${method} ${safeUrl} | ip=${ip} | ua=${userAgent.slice(0, 60)}` +
      (req.body && Object.keys(req.body).length
        ? ` | body=${summarise(req.body)}`
        : ''),
    );

    // ── RESPONSE ─────────────────────────────────────────────────────────────
    res.on('finish', () => {
      const ms = Date.now() - start;
      const { statusCode } = res;
      const userId = (req as any).user?.uid ?? 'anon';

      const status =
        statusCode >= 500 ? `[ERR ${statusCode}]` :
        statusCode >= 400 ? `[WARN ${statusCode}]` :
        statusCode >= 300 ? `[REDIR ${statusCode}]` :
        `[OK ${statusCode}]`;

      const logFn =
        statusCode >= 500 ? this.logger.error.bind(this.logger) :
        statusCode >= 400 ? this.logger.warn.bind(this.logger) :
        this.logger.log.bind(this.logger);

      logFn(
        `[${correlationId}] ← ${status} ${method} ${safeUrl} | ${ms}ms | uid=${userId}`,
      );
    });

    next();
  }
}
