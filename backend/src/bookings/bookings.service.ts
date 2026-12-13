import {
  bookingsRepository,
  type BookingRecord,
  type MyBookingRecord,
} from './bookings.repository.js';
import { AppError } from '../middleware/errorHandler.js';

export interface BookTicketsInput {
  userId: number;
  eventId: number;
  tickets?: unknown;
  idempotencyKey?: unknown;
}

export class BookingsService {
  async bookTickets(input: BookTicketsInput): Promise<BookingRecord> {
    if (
      typeof input.tickets !== 'number' ||
      !Number.isInteger(input.tickets) ||
      input.tickets < 1
    ) {
      throw new AppError('tickets must be a positive integer of at least 1', 400);
    }

    let normalizedKey: string | null = null;
    if (input.idempotencyKey !== undefined && input.idempotencyKey !== null) {
      if (typeof input.idempotencyKey !== 'string') {
        throw new AppError('Idempotency-Key must be a string', 400);
      }
      const trimmed = input.idempotencyKey.trim();
      normalizedKey = trimmed.length > 0 ? trimmed : null;
    }

    return bookingsRepository.createBooking({
      userId: input.userId,
      eventId: input.eventId,
      quantity: input.tickets,
      idempotencyKey: normalizedKey,
    });
  }

  async listMyBookings(userId: number): Promise<MyBookingRecord[]> {
    return bookingsRepository.findByUserId(userId);
  }

  async cancelBooking(bookingId: number, userId: number): Promise<BookingRecord> {
    return bookingsRepository.cancelBooking(bookingId, userId);
  }
}

export const bookingsService = new BookingsService();
