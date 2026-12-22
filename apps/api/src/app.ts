import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { allowedOrigins, isProduction } from './config/env.js';
import { generalLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { systemRouter } from './routes/systemRoutes.js';
import { authRouter } from './routes/authRoutes.js';
import { userRouter } from './routes/userRoutes.js';
import { reportRouter } from './routes/reportRoutes.js';
import { accountRouter } from './routes/accountRoutes.js';
import { planRouter } from './routes/planRoutes.js';
import { compareReportActionRouter, comparisonRouter } from './routes/comparisonRoutes.js';
import { aiRouter } from './routes/aiRoutes.js';
import { disputeRouter } from './routes/disputeRoutes.js';
import { notificationRouter } from './routes/notificationRoutes.js';

export function createApp() {
  const app = express();

  // Trust reverse proxy (Render / Vercel / Cloudflare)
  app.set('trust proxy', 1);

  // Security headers
  app.use(
    helmet({
      contentSecurityPolicy: isProduction ? undefined : false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  // Strict CORS allowlist
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (allowedOrigins.includes(origin) || (!isProduction && /^http:\/\/localhost:\d+$/.test(origin))) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} not permitted by CORS policy`));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(cookieParser());

  // Health & readiness endpoints (exempt from strict rate limiting)
  app.use('/', systemRouter);

  // General rate limit for API routes
  app.use('/api', generalLimiter);

  // Note: /api/reports/compare MUST be mounted before /api/reports/:id
  app.use('/api/reports/compare', compareReportActionRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/users', userRouter);
  app.use('/api/reports', reportRouter);
  app.use('/api/accounts', accountRouter);
  app.use('/api/plans', planRouter);
  app.use('/api/comparisons', comparisonRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/disputes', disputeRouter);
  app.use('/api/notifications', notificationRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
