import type { Request, Response, NextFunction } from 'express';

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  console.error('[Unhandled Error]', err.stack ?? err.message);
  res.status(500).json({ error: 'Internal server error', details: err.message });
}

export function notFound(req: Request, res: Response): void {
  res.status(404).json({ error: `${req.method} ${req.path} — not found` });
}
