import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { prisma } from '@twiggy/database';
import { authRouter } from './auth/router.js';
import { usersRouter } from './users/router.js';
import { restaurantsRouter } from './restaurants/router.js';
import { cartRouter } from './cart/router.js';
import { ordersRouter } from './orders/router.js';
import { chatRouter } from './agent/router.js';
import { errorHandler } from './middleware/error-handler.js';

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*',
      credentials: true,
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-LLM-Api-Key',
        'X-LLM-Provider',
        'X-LLM-Model',
      ],
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: Number(process.env.API_RATE_LIMIT_MAX ?? 600),
    keyGenerator: (req) =>
      req.headers.authorization || ipKeyGenerator(req.ip ?? '127.0.0.1'),
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.get('/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({
        status: 'ok',
        service: 'twiggy-commerce-api',
        database: 'connected',
      });
    } catch (err) {
      res.status(503).json({
        status: 'degraded',
        service: 'twiggy-commerce-api',
        database: 'disconnected',
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  app.use('/api', apiLimiter);
  app.use('/api', authRouter);
  app.use('/api', usersRouter);
  app.use('/api', restaurantsRouter);
  app.use('/api', cartRouter);
  app.use('/api', ordersRouter);
  app.use('/api', chatRouter);

  app.use(errorHandler);
  return app;
}
