import { pool } from '../db/pool.js';
import { AppError } from '../middleware/errorHandler.js';

export type BookingStatus = 'CONFIRMED' | 'CANCELLED';

export interface BookingRecord {
  id: number;
  bookingId: string;
  userId: number;
  eventId: number;
  quantity: number;
  ticketPrice: number;
  totalAmount: number;
  status: BookingStatus;
  createdAt: string;
  cancelledAt: string | null;
}

export interface CreateBookingInput {
  userId: number;
  eventId: number;
  quantity: number;
  idempotencyKey: string | null;
}

interface BookingRow {
  id: string;
  booking_id: string;
  user_id: string;
  event_id: string;
  quantity: number;
  ticket_price: string;
  total_amount: string;
  status: BookingStatus;
  created_at: Date;
  cancelled_at: Date | null;
}

function mapBookingRow(row: BookingRow): BookingRecord {
  return {
    id: Number(row.id),
    bookingId: row.booking_id,
    userId: Number(row.user_id),
    eventId: Number(row.event_id),
    quantity: row.quantity,
    ticketPrice: Number(row.ticket_price),
    totalAmount: Number(row.total_amount),
    status: row.status,
    createdAt: row.created_at.toISOString(),
    cancelledAt: row.cancelled_at ? row.cancelled_at.toISOString() : null,
  };
}

export class BookingsRepository {
  async findByUserAndIdempotencyKey(
    userId: number,
    idempotencyKey: string
  ): Promise<BookingRecord | null> {
    const result = await pool.query<BookingRow>(
      `SELECT id, booking_id, user_id, event_id, quantity, ticket_price, total_amount,
              status, created_at, cancelled_at
       FROM bookings
       WHERE user_id = $1 AND idempotency_key = $2`,
      [userId, idempotencyKey]
    );

    return result.rows[0] ? mapBookingRow(result.rows[0]) : null;
  }

  async createBooking(input: CreateBookingInput): Promise<BookingRecord> {
    if (input.idempotencyKey) {
      const existing = await this.findByUserAndIdempotencyKey(input.userId, input.idempotencyKey);
      if (existing) {
        if (existing.eventId !== input.eventId || existing.quantity !== input.quantity) {
          throw new AppError('Idempotency-Key reused with different booking parameters', 409);
        }
        return existing;
      }
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const updateEventResult = await client.query<{ ticket_price: string }>(
        `UPDATE events
         SET available_seats = available_seats - $1,
             updated_at = NOW()
         WHERE id = $2
           AND status = 'ACTIVE'
           AND event_datetime > NOW()
           AND available_seats >= $1
         RETURNING ticket_price`,
        [input.quantity, input.eventId]
      );

      if (updateEventResult.rows.length === 0) {
        const eventCheck = await client.query<{
          status: string;
          event_datetime: Date;
          available_seats: number;
        }>('SELECT status, event_datetime, available_seats FROM events WHERE id = $1', [
          input.eventId,
        ]);

        const eventRow = eventCheck.rows[0];
        if (!eventRow) {
          throw new AppError('Event not found', 404);
        }
        if (eventRow.status !== 'ACTIVE') {
          throw new AppError('Cancelled events cannot be booked', 409);
        }
        if (eventRow.event_datetime.getTime() <= Date.now()) {
          throw new AppError('Past events cannot be booked', 409);
        }
        throw new AppError('Insufficient seats available', 409);
      }

      const ticketPrice = Number(updateEventResult.rows[0].ticket_price);
      const totalAmount = Number((ticketPrice * input.quantity).toFixed(2));

      const utcYear = new Date().getUTCFullYear();
      const counterResult = await client.query<{ last_seq: number }>(
        `INSERT INTO public_id_counters (entity, year_num, last_seq)
         VALUES ('BOOKING', $1, 1)
         ON CONFLICT (entity, year_num)
         DO UPDATE SET last_seq = public_id_counters.last_seq + 1
         RETURNING last_seq`,
        [utcYear]
      );
      const seq = String(counterResult.rows[0].last_seq).padStart(6, '0');
      const bookingId = `BKG-${utcYear}-${seq}`;

      const insertResult = await client.query<BookingRow>(
        `INSERT INTO bookings (
           booking_id, user_id, event_id, quantity, ticket_price, total_amount,
           status, idempotency_key
         )
         VALUES ($1, $2, $3, $4, $5, $6, 'CONFIRMED', $7)
         RETURNING id, booking_id, user_id, event_id, quantity, ticket_price, total_amount,
                   status, created_at, cancelled_at`,
        [
          bookingId,
          input.userId,
          input.eventId,
          input.quantity,
          ticketPrice,
          totalAmount,
          input.idempotencyKey,
        ]
      );

      await client.query('COMMIT');
      return mapBookingRow(insertResult.rows[0]);
    } catch (error) {
      await client.query('ROLLBACK');
      if (
        input.idempotencyKey &&
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === '23505'
      ) {
        const existing = await this.findByUserAndIdempotencyKey(input.userId, input.idempotencyKey);
        if (existing) {
          if (existing.eventId !== input.eventId || existing.quantity !== input.quantity) {
            throw new AppError('Idempotency-Key reused with different booking parameters', 409);
          }
          return existing;
        }
      }
      throw error;
    } finally {
      client.release();
    }
  }
}

export const bookingsRepository = new BookingsRepository();
