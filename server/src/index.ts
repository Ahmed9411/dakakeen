import * as dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import businessesRouter from './routes/businesses';
import productsRouter from './routes/products';
import citiesRouter from './routes/cities';
import favoritesRouter from './routes/favorites';
import uploadRouter from './routes/upload';
import adminRouter from './routes/admin';
import reviewsRouter from './routes/reviews';
import reportsRouter from './routes/reports';
import { errorHandler, notFound } from './middleware/errorHandler';

const app = express();
const PORT = parseInt(process.env.PORT ?? '3001', 10);

// ── Security ─────────────────────────────────────────────────────────────────
app.use(helmet());

const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length
      ? (origin, cb) => {
          // Allow requests with no origin (mobile apps, curl, etc.)
          if (!origin || allowedOrigins.includes(origin)) {
            cb(null, true);
          } else {
            cb(new Error(`CORS: origin ${origin} not allowed`));
          }
        }
      : true, // allow all in development
    credentials: true,
  }),
);

// ── Rate limiting ─────────────────────────────────────────────────────────────
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests — please try again later' },
});
app.use(limiter);

// ── Body parsers ──────────────────────────────────────────────────────────────
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'dakakeen-api',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  });
});

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/businesses', businessesRouter);
app.use('/api/products', productsRouter);
app.use('/api/cities', citiesRouter);
app.use('/api/favorites', favoritesRouter);
app.use('/api/upload', uploadRouter);
app.use('/api/admin', adminRouter);
app.use('/api/reviews', reviewsRouter);
app.use('/api/reports', reportsRouter);

// ── Error handling ────────────────────────────────────────────────────────────
app.use(notFound);
app.use(errorHandler);

// ── Start ─────────────────────────────────────────────────────────────────────
// Bind to 0.0.0.0 so the API is reachable from a phone on the same Wi-Fi.
// (Default Node binding can be IPv6-only on some setups, which silently
// rejects connections from Android emulators and LAN devices.)
app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🚀 Dakakeen API running on http://0.0.0.0:${PORT} (LAN-reachable)`);
  console.log(`   Health: http://localhost:${PORT}/api/health\n`);
});

export default app;
