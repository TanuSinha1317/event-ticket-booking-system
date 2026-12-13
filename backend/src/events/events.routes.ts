import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { eventsController } from './events.controller.js';

export const eventsRouter = Router();

eventsRouter.post('/', authenticate, requireRole('ADMIN'), (req, res) =>
  eventsController.create(req, res)
);
