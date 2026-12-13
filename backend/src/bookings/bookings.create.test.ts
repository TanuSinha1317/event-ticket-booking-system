import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../app.js';
import { pool } from '../db/pool.js';

async function resetTablesIfPresent(): Promise<void> {
  await pool.query(`
    DO $$
    BEGIN
      IF to_regclass('public.bookings') IS NOT NULL THEN
        TRUNCATE TABLE bookings RESTART IDENTITY CASCADE;
      END IF;
      IF to_regclass('public.events') IS NOT NULL THEN
        TRUNCATE TABLE events RESTART IDENTITY CASCADE;
      END IF;
      IF to_regclass('public.users') IS NOT NULL THEN
        TRUNCATE TABLE users RESTART IDENTITY CASCADE;
      END IF;
    END $$;
  `);
}

function createAuthToken(userId: number, role: 'ADMIN' | 'CUSTOMER'): string {
  const secret = process.env.JWT_SECRET ?? 'test-jwt-secret-for-vitest-only';
  return jwt.sign({ userId, role }, secret, {
    subject: String(userId),
    expiresIn: '1h',
  });
}

async function seedCustomer(
  email = 'customer@example.com'
): Promise<{ id: number; token: string }> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ('Test Customer', $1, '$2a$10$abcdefghijklmnopqrstuv123456789012345678901234567890', 'CUSTOMER')
     RETURNING id`,
    [email]
  );
  const id = Number(result.rows[0].id);
  return { id, token: createAuthToken(id, 'CUSTOMER') };
}

async function seedEvent(
  overrides: {
    eventId?: string;
    eventCode?: string;
    eventDatetime?: string;
    ticketPrice?: number;
    totalCapacity?: number;
    availableSeats?: number;
    status?: 'ACTIVE' | 'CANCELLED';
  } = {}
): Promise<number> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO events (
       event_id, event_code, name, category, venue,
       event_datetime, ticket_price, total_capacity, available_seats, status
     )
     VALUES ($1, $2, 'Live Concert', 'concert', 'Main Arena', $3, $4, $5, $6, $7)
     RETURNING id`,
    [
      overrides.eventId ?? 'EVT260001',
      overrides.eventCode ?? 'CONCERT-01',
      overrides.eventDatetime ?? '2026-12-28T19:00:00.000Z',
      overrides.ticketPrice ?? 150,
      overrides.totalCapacity ?? 10,
      overrides.availableSeats ?? 10,
      overrides.status ?? 'ACTIVE',
    ]
  );
  return Number(result.rows[0].id);
}

describe('POST /api/events/:id/book — ticket booking & transaction integrity', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetTablesIfPresent();
  });

  afterAll(async () => {
    await pool.end();
  });

  it('books tickets for an authenticated customer, deducts seats, generates BKG-YYYY-NNNNNN ID, and persists booking snapshot', async () => {
    const customer = await seedCustomer();
    const eventId = await seedEvent({ ticketPrice: 150, totalCapacity: 10, availableSeats: 10 });

    const response = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ tickets: 2 });

    expect(response.status).toBe(201);
    expect(response.body.booking).toEqual({
      id: expect.any(Number),
      bookingId: expect.stringMatching(/^BKG-\d{4}-\d{6,}$/),
      userId: customer.id,
      eventId,
      quantity: 2,
      ticketPrice: 150,
      totalAmount: 300,
      status: 'CONFIRMED',
      createdAt: expect.any(String),
      cancelledAt: null,
    });

    const eventResult = await pool.query<{ available_seats: number }>(
      'SELECT available_seats FROM events WHERE id = $1',
      [eventId]
    );
    expect(eventResult.rows[0].available_seats).toBe(8);

    const bookingResult = await pool.query(
      `SELECT id, booking_id, user_id, event_id, quantity, ticket_price, total_amount, status, created_at, cancelled_at
       FROM bookings
       WHERE id = $1`,
      [response.body.booking.id]
    );
    expect(bookingResult.rows).toHaveLength(1);
    const stored = bookingResult.rows[0];
    expect(stored.booking_id).toBe(response.body.booking.bookingId);
    expect(Number(stored.user_id)).toBe(customer.id);
    expect(Number(stored.event_id)).toBe(eventId);
    expect(stored.quantity).toBe(2);
    expect(Number(stored.ticket_price)).toBe(150);
    expect(Number(stored.total_amount)).toBe(300);
    expect(stored.status).toBe('CONFIRMED');
    expect(stored.created_at).toBeInstanceOf(Date);
    expect(stored.cancelled_at).toBeNull();
  });

  it('generates distinct public Booking IDs and allows legitimate repeat bookings', async () => {
    const customer = await seedCustomer();
    const eventId = await seedEvent({ totalCapacity: 10, availableSeats: 10 });

    const first = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ tickets: 2 });

    const second = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ tickets: 3 });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(first.body.booking.bookingId).not.toBe(second.body.booking.bookingId);

    const eventResult = await pool.query<{ available_seats: number }>(
      'SELECT available_seats FROM events WHERE id = $1',
      [eventId]
    );
    expect(eventResult.rows[0].available_seats).toBe(5);
  });

  it('rejects unauthenticated requests with HTTP 401', async () => {
    const eventId = await seedEvent();

    const response = await request(app).post(`/api/events/${eventId}/book`).send({ tickets: 2 });

    expect(response.status).toBe(401);
    expect(typeof response.body.message).toBe('string');
  });

  it('rejects zero, negative, fractional, and missing ticket quantities with HTTP 400 and leaves seats unchanged', async () => {
    const customer = await seedCustomer();
    const eventId = await seedEvent({ totalCapacity: 10, availableSeats: 10 });

    for (const invalidBody of [
      { tickets: 0 },
      { tickets: -2 },
      { tickets: 1.5 },
      { tickets: '2' },
      {},
    ]) {
      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${customer.token}`)
        .send(invalidBody);

      expect(response.status).toBe(400);
      expect(typeof response.body.message).toBe('string');
    }

    const eventResult = await pool.query<{ available_seats: number }>(
      'SELECT available_seats FROM events WHERE id = $1',
      [eventId]
    );
    expect(eventResult.rows[0].available_seats).toBe(10);
  });

  it('rejects quantities exceeding available seats with HTTP 409 and leaves availability unchanged', async () => {
    const customer = await seedCustomer();
    const eventId = await seedEvent({ totalCapacity: 10, availableSeats: 3 });

    const response = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ tickets: 4 });

    expect(response.status).toBe(409);
    expect(typeof response.body.message).toBe('string');

    const eventResult = await pool.query<{ available_seats: number }>(
      'SELECT available_seats FROM events WHERE id = $1',
      [eventId]
    );
    expect(eventResult.rows[0].available_seats).toBe(3);
  });

  it('rejects bookings for past, cancelled, and nonexistent events without altering availability', async () => {
    const customer = await seedCustomer();
    const pastEventId = await seedEvent({
      eventId: 'EVT260002',
      eventCode: 'PAST-01',
      eventDatetime: '2025-01-01T10:00:00.000Z',
      availableSeats: 10,
    });
    const cancelledEventId = await seedEvent({
      eventId: 'EVT260003',
      eventCode: 'CANCEL-01',
      status: 'CANCELLED',
      availableSeats: 10,
    });

    const pastRes = await request(app)
      .post(`/api/events/${pastEventId}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ tickets: 2 });
    expect(pastRes.status).toBe(409);

    const cancelledRes = await request(app)
      .post(`/api/events/${cancelledEventId}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ tickets: 2 });
    expect(cancelledRes.status).toBe(409);

    const missingRes = await request(app)
      .post('/api/events/999999/book')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ tickets: 2 });
    expect(missingRes.status).toBe(404);

    const seatsCheck = await pool.query<{ available_seats: number }>(
      'SELECT available_seats FROM events WHERE id = ANY($1) ORDER BY id',
      [[pastEventId, cancelledEventId]]
    );
    expect(seatsCheck.rows.map((r) => r.available_seats)).toEqual([10, 10]);
  });

  it('prevents overbooking when concurrent booking requests compete for remaining seats', async () => {
    const customerOne = await seedCustomer('c1@example.com');
    const customerTwo = await seedCustomer('c2@example.com');
    const eventId = await seedEvent({ totalCapacity: 5, availableSeats: 5 });

    const [resOne, resTwo] = await Promise.all([
      request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${customerOne.token}`)
        .send({ tickets: 3 }),
      request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${customerTwo.token}`)
        .send({ tickets: 3 }),
    ]);

    const statuses = [resOne.status, resTwo.status].sort();
    expect(statuses).toEqual([201, 409]);

    const eventResult = await pool.query<{ available_seats: number }>(
      'SELECT available_seats FROM events WHERE id = $1',
      [eventId]
    );
    expect(eventResult.rows[0].available_seats).toBe(2);

    const bookingsResult = await pool.query<{ count: string }>(
      'SELECT COUNT(*) AS count FROM bookings WHERE event_id = $1',
      [eventId]
    );
    expect(Number(bookingsResult.rows[0].count)).toBe(1);
  });

  it('treats repeated requests with the same Idempotency-Key as idempotent without duplicating bookings or seat deductions', async () => {
    const customer = await seedCustomer();
    const eventId = await seedEvent({ totalCapacity: 10, availableSeats: 10 });

    const first = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .set('Idempotency-Key', 'idem-key-123')
      .send({ tickets: 2 });

    const replay = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${customer.token}`)
      .set('Idempotency-Key', 'idem-key-123')
      .send({ tickets: 2 });

    expect(first.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(replay.body.booking.id).toBe(first.body.booking.id);
    expect(replay.body.booking.bookingId).toBe(first.body.booking.bookingId);

    const eventResult = await pool.query<{ available_seats: number }>(
      'SELECT available_seats FROM events WHERE id = $1',
      [eventId]
    );
    expect(eventResult.rows[0].available_seats).toBe(8);

    const bookingsResult = await pool.query<{ count: string }>(
      'SELECT COUNT(*) AS count FROM bookings WHERE event_id = $1',
      [eventId]
    );
    expect(Number(bookingsResult.rows[0].count)).toBe(1);
  });

  it('rolls back seat deduction if booking insertion fails within the transaction', async () => {
    const customer = await seedCustomer();
    const eventId = await seedEvent({ totalCapacity: 10, availableSeats: 10 });

    await pool.query(`
      DO $$
      BEGIN
        IF to_regclass('public.bookings') IS NOT NULL THEN
          CREATE OR REPLACE FUNCTION fail_booking_insert_test() RETURNS TRIGGER AS $fn$
          BEGIN
            RAISE EXCEPTION 'Simulated booking insertion failure';
          END;
          $fn$ LANGUAGE plpgsql;

          DROP TRIGGER IF EXISTS trg_fail_booking_insert_test ON bookings;
          CREATE TRIGGER trg_fail_booking_insert_test
            BEFORE INSERT ON bookings
            FOR EACH ROW
            EXECUTE FUNCTION fail_booking_insert_test();
        END IF;
      END $$;
    `);

    try {
      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${customer.token}`)
        .send({ tickets: 2 });

      expect(response.status).toBe(500);
      expect(response.body).toEqual({ message: 'Internal server error' });

      const eventResult = await pool.query<{ available_seats: number }>(
        'SELECT available_seats FROM events WHERE id = $1',
        [eventId]
      );
      expect(eventResult.rows[0].available_seats).toBe(10);

      const bookingsResult = await pool.query<{ count: string }>(
        'SELECT COUNT(*) AS count FROM bookings WHERE event_id = $1',
        [eventId]
      );
      expect(Number(bookingsResult.rows[0].count)).toBe(0);
    } finally {
      await pool.query(`
        DO $$
        BEGIN
          IF to_regclass('public.bookings') IS NOT NULL THEN
            DROP TRIGGER IF EXISTS trg_fail_booking_insert_test ON bookings;
          END IF;
          DROP FUNCTION IF EXISTS fail_booking_insert_test();
        END $$;
      `);
    }
  });
});
