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

export interface MyBookingRecord extends BookingRecord {
  eventName: string;
  publicEventId: string;
  eventDatetime: string;
  venue: string;
  eventStatus: string;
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

interface MyBookingRow extends BookingRow {
  event_name: string;
  public_event_id: string;
  event_datetime: Date;
  venue: string;
  event_status: string;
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

function mapMyBookingRow(row: MyBookingRow): MyBookingRecord {
  return {
    ...mapBookingRow(row),
    eventName: row.event_name,
    publicEventId: row.public_event_id,
    eventDatetime: row.event_datetime.toISOString(),
    venue: row.venue,
    eventStatus: row.event_status,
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

  async findByUserId(userId: number): Promise<MyBookingRecord[]> {
    const result = await pool.query<MyBookingRow>(
      `SELECT b.id, b.booking_id, b.user_id, b.event_id, b.quantity, b.ticket_price, b.total_amount,
              b.status, b.created_at, b.cancelled_at,
              e.name AS event_name, e.event_id AS public_event_id,
              e.event_datetime, e.venue, e.status AS event_status
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       WHERE b.user_id = $1
       ORDER BY b.created_at DESC, b.id DESC`,
      [userId]
    );

    return result.rows.map(mapMyBookingRow);
  }

  async cancelBooking(bookingId: number, userId: number): Promise<BookingRecord> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const lookupResult = await client.query<{ event_id: string }>(
        'SELECT event_id FROM bookings WHERE id = $1',
        [bookingId]
      );
      if (lookupResult.rows.length === 0) {
        throw new AppError('Booking not found', 404);
      }

      const eventId = Number(lookupResult.rows[0].event_id);

      // Lock event row first to maintain consistent locking order with booking creation and event deletion
      const eventResult = await client.query<{ event_datetime: Date }>(
        'SELECT event_datetime FROM events WHERE id = $1 FOR UPDATE',
        [eventId]
      );

      const bookingResult = await client.query<{
        id: string;
        user_id: string;
        quantity: number;
        status: BookingStatus;
      }>('SELECT id, user_id, quantity, status FROM bookings WHERE id = $1 FOR UPDATE', [
        bookingId,
      ]);

      const bookingRow = bookingResult.rows[0];
      if (!bookingRow) {
        throw new AppError('Booking not found', 404);
      }
      if (Number(bookingRow.user_id) !== userId) {
        throw new AppError('You are not authorized to cancel this booking', 403);
      }
      if (bookingRow.status !== 'CONFIRMED') {
        throw new AppError('Booking is already cancelled', 409);
      }

      const eventRow = eventResult.rows[0];
      if (!eventRow || eventRow.event_datetime.getTime() <= Date.now()) {
        throw new AppError('Cannot cancel booking after the event has started', 409);
      }

      const updateBookingResult = await client.query<BookingRow>(
        `UPDATE bookings
         SET status = 'CANCELLED',
             cancelled_at = NOW()
         WHERE id = $1 AND status = 'CONFIRMED'
         RETURNING id, booking_id, user_id, event_id, quantity, ticket_price, total_amount,
                   status, created_at, cancelled_at`,
        [bookingId]
      );

      if (updateBookingResult.rows.length === 0) {
        throw new AppError('Booking is already cancelled', 409);
      }

      await client.query(
        `UPDATE events
         SET available_seats = available_seats + $1,
             updated_at = NOW()
         WHERE id = $2`,
        [bookingRow.quantity, eventId]
      );

      await client.query('COMMIT');
      return mapBookingRow(updateBookingResult.rows[0]);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

export const bookingsRepository = new BookingsRepository();
