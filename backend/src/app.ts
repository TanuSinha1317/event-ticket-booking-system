import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { checkDatabaseConnection } from './db/pool.js';
import { authRouter } from './auth/auth.routes.js';
import { bookingsRouter } from './bookings/bookings.routes.js';
import { eventsRouter } from './events/events.routes.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();

  app.use(cors({ origin: env.corsOrigin }));
  app.use(express.json());

  app.use('/api/auth', authRouter);
  app.use('/api/events', eventsRouter);
  app.use('/api/bookings', bookingsRouter);

  app.get('/api/health', async (_req, res) => {
    try {
      const connected = await checkDatabaseConnection();
      res.status(200).json({
        status: 'ok',
        database: connected ? 'connected' : 'disconnected',
      });
    } catch {
      res.status(503).json({
        status: 'error',
        database: 'disconnected',
      });
    }
  });

  app.use(errorHandler);

  return app;
}
