import type { Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler.js';
import { bookingsService } from './bookings.service.js';

function parseEventIdParam(rawId: string | string[] | undefined): number {
  const idString = Array.isArray(rawId) ? rawId[0] : rawId;
  const parsed = Number(idString);
  if (!idString || !Number.isInteger(parsed) || parsed < 1) {
    throw new AppError('Invalid event ID', 400);
  }
  return parsed;
}

export class BookingsController {
  async book(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const eventId = parseEventIdParam(req.params.id);
    const body =
      typeof req.body === 'object' && req.body !== null ? (req.body as { tickets?: unknown }) : {};
    const idempotencyKey = req.header('Idempotency-Key');

    const booking = await bookingsService.bookTickets({
      userId: req.user.id,
      eventId,
      tickets: body.tickets,
      idempotencyKey,
    });

    res.status(201).json({ booking });
  }

  async listMyBookings(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const bookings = await bookingsService.listMyBookings(req.user.id);
    res.status(200).json({ bookings });
  }

  async cancel(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const bookingId = parseEventIdParam(req.params.id);
    const booking = await bookingsService.cancelBooking(bookingId, req.user.id);
    res.status(200).json({ booking });
  }
}

export const bookingsController = new BookingsController();
