import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';

const SAFE_REQUEST_ID_RE = /^[A-Za-z0-9._-]{8,64}$/;

/**
 * Attaches a correlation ID to every request (`req.requestId`) and echoes it
 * back as `X-Request-Id`. Accepts a safe client-provided ID when present so
 * upstream proxies/load balancers can correlate traces without log injection.
 */
export function requestIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const incoming = req.headers['x-request-id'];
  const id =
    typeof incoming === 'string' && SAFE_REQUEST_ID_RE.test(incoming.trim())
      ? incoming.trim()
      : crypto.randomUUID();

  req.requestId = id;
  res.setHeader('X-Request-Id', id);
  next();
}
