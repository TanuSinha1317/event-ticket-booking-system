import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { bookingsController } from '../bookings/bookings.controller.js';
import { eventsController } from './events.controller.js';

export const eventsRouter = Router();

eventsRouter.get('/', authenticate, (req, res) => eventsController.list(req, res));

eventsRouter.get('/search', authenticate, (req, res) => eventsController.search(req, res));

eventsRouter.post('/', authenticate, requireRole('ADMIN'), (req, res) =>
  eventsController.create(req, res)
);

eventsRouter.put('/:id', authenticate, requireRole('ADMIN'), (req, res) =>
  eventsController.update(req, res)
);

eventsRouter.delete('/:id', authenticate, requireRole('ADMIN'), (req, res) =>
  eventsController.remove(req, res)
);

eventsRouter.post('/:id/add-seats', authenticate, requireRole('ADMIN'), (req, res) =>
  eventsController.addSeats(req, res)
);

eventsRouter.post('/:id/book', authenticate, (req, res) => bookingsController.book(req, res));
