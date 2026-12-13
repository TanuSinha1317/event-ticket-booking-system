import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { bookingsController } from './bookings.controller.js';

export const bookingsRouter = Router();

bookingsRouter.get('/me', authenticate, (req, res) => bookingsController.listMyBookings(req, res));

bookingsRouter.post('/:id/cancel', authenticate, (req, res) => bookingsController.cancel(req, res));
