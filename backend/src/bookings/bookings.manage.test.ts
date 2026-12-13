import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../app.js';
import { pool } from '../db/pool.js';

function createAuthToken(userId: number, role: 'ADMIN' | 'CUSTOMER'): string {
  const secret = process.env.JWT_SECRET ?? 'test-jwt-secret-for-vitest-only';
  return jwt.sign({ userId, role }, secret, {
    subject: String(userId),
    expiresIn: '1h',
  });
}

async function seedUser(email: string, role: 'ADMIN' | 'CUSTOMER' = 'CUSTOMER') {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, '$2a$10$abcdefghijklmnopqrstuv123456789012345678901234567890', $3)
     RETURNING id`,
    [role === 'ADMIN' ? 'Admin User' : 'Customer User', email, role]
  );
  const id = Number(result.rows[0].id);
  return { id, token: createAuthToken(id, role) };
}

async function seedEvent(
  overrides: {
    eventId?: string;
    eventCode?: string;
    name?: string;
    eventDatetime?: string;
    ticketPrice?: number;
    totalCapacity?: number;
    availableSeats?: number;
  } = {}
): Promise<number> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO events (
       event_id, event_code, name, category, venue,
       event_datetime, ticket_price, total_capacity, available_seats, status
     )
     VALUES ($1, $2, $3, 'concert', 'Main Arena', $4, $5, $6, $7, 'ACTIVE')
     RETURNING id`,
    [
      overrides.eventId ?? 'EVT260001',
      overrides.eventCode ?? 'EVT-01',
      overrides.name ?? 'Live Concert',
      overrides.eventDatetime ?? '2026-12-28T19:00:00.000Z',
      overrides.ticketPrice ?? 100,
      overrides.totalCapacity ?? 100,
      overrides.availableSeats ?? 100,
    ]
  );
  return Number(result.rows[0].id);
}

describe('My Bookings, Cancellation & Event-Booking Integrity', () => {
  const app = createApp();

  beforeEach(async () => {
    await pool.query('TRUNCATE TABLE bookings, events, users RESTART IDENTITY CASCADE');
  });

  afterAll(async () => {
    await pool.end();
  });

  describe('GET /api/bookings/me', () => {
    it('returns only the authenticated customer bookings (confirmed and cancelled) and preserves original prices after event price update', async () => {
      const admin = await seedUser('admin@example.com', 'ADMIN');
      const customerOne = await seedUser('c1@example.com');
      const customerTwo = await seedUser('c2@example.com');
      const eventId = await seedEvent({ ticketPrice: 100, totalCapacity: 50, availableSeats: 50 });

      const bookOne = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${customerOne.token}`)
        .send({ tickets: 2 });
      expect(bookOne.status).toBe(201);

      const bookTwo = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${customerTwo.token}`)
        .send({ tickets: 3 });
      expect(bookTwo.status).toBe(201);

      // Update event ticket price from 100 to 250
      const updateEventRes = await request(app)
        .put(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'EVT-01',
          name: 'Live Concert',
          category: 'concert',
          venue: 'Main Arena',
          eventDatetime: '2026-12-28T19:00:00.000Z',
          ticketPrice: 250,
          totalCapacity: 50,
        });
      expect(updateEventRes.status).toBe(200);

      // Book a second time at the new price (250) and cancel it
      const bookThree = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${customerOne.token}`)
        .send({ tickets: 1 });
      expect(bookThree.status).toBe(201);

      await pool.query(
        `UPDATE bookings SET status = 'CANCELLED', cancelled_at = NOW() WHERE id = $1`,
        [bookThree.body.booking.id]
      );

      const meRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${customerOne.token}`);

      expect(meRes.status).toBe(200);
      expect(meRes.body.bookings).toHaveLength(2);

      const returnedIds = meRes.body.bookings.map((b: { id: number }) => b.id);
      expect(returnedIds).toContain(bookOne.body.booking.id);
      expect(returnedIds).toContain(bookThree.body.booking.id);
      expect(returnedIds).not.toContain(bookTwo.body.booking.id);

      const firstBooking = meRes.body.bookings.find(
        (b: { id: number }) => b.id === bookOne.body.booking.id
      );
      expect(firstBooking.ticketPrice).toBe(100);
      expect(firstBooking.totalAmount).toBe(200);
      expect(firstBooking.status).toBe('CONFIRMED');

      const cancelledBooking = meRes.body.bookings.find(
        (b: { id: number }) => b.id === bookThree.body.booking.id
      );
      expect(cancelledBooking.ticketPrice).toBe(250);
      expect(cancelledBooking.totalAmount).toBe(250);
      expect(cancelledBooking.status).toBe('CANCELLED');
    });

    it('rejects unauthenticated requests with HTTP 401', async () => {
      const response = await request(app).get('/api/bookings/me');
      expect(response.status).toBe(401);
      expect(typeof response.body.message).toBe('string');
    });
  });

  describe('POST /api/bookings/:id/cancel', () => {
    it('cancels the owner confirmed booking before event start and restores exact ticket quantity', async () => {
      const customer = await seedUser('c1@example.com');
      const eventId = await seedEvent({ totalCapacity: 20, availableSeats: 20 });

      const bookRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${customer.token}`)
        .send({ tickets: 4 });
      expect(bookRes.status).toBe(201);
      const bookingId = bookRes.body.booking.id;

      const cancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${customer.token}`);

      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.booking.id).toBe(bookingId);
      expect(cancelRes.body.booking.status).toBe('CANCELLED');
      expect(typeof cancelRes.body.booking.cancelledAt).toBe('string');

      const eventCheck = await pool.query<{ available_seats: number }>(
        'SELECT available_seats FROM events WHERE id = $1',
        [eventId]
      );
      expect(eventCheck.rows[0].available_seats).toBe(20);
    });

    it('rejects repeated cancellation with HTTP 409 and does not restore seats twice', async () => {
      const customer = await seedUser('c1@example.com');
      const eventId = await seedEvent({ totalCapacity: 20, availableSeats: 20 });

      const bookRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${customer.token}`)
        .send({ tickets: 4 });
      const bookingId = bookRes.body.booking.id;

      const firstCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${customer.token}`);
      expect(firstCancel.status).toBe(200);

      const secondCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${customer.token}`);
      expect(secondCancel.status).toBe(409);

      const eventCheck = await pool.query<{ available_seats: number }>(
        'SELECT available_seats FROM events WHERE id = $1',
        [eventId]
      );
      expect(eventCheck.rows[0].available_seats).toBe(20);
    });

    it('prevents concurrent cancellations from restoring seats twice', async () => {
      const customer = await seedUser('c1@example.com');
      const eventId = await seedEvent({ totalCapacity: 20, availableSeats: 20 });

      const bookRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${customer.token}`)
        .send({ tickets: 4 });
      const bookingId = bookRes.body.booking.id;

      const [resOne, resTwo] = await Promise.all([
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${customer.token}`),
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${customer.token}`),
      ]);

      expect([resOne.status, resTwo.status].sort()).toEqual([200, 409]);

      const eventCheck = await pool.query<{ available_seats: number }>(
        'SELECT available_seats FROM events WHERE id = $1',
        [eventId]
      );
      expect(eventCheck.rows[0].available_seats).toBe(20);
    });

    it('rejects cancellation by a different customer with HTTP 403', async () => {
      const owner = await seedUser('owner@example.com');
      const otherCustomer = await seedUser('other@example.com');
      const eventId = await seedEvent({ totalCapacity: 20, availableSeats: 20 });

      const bookRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ tickets: 2 });
      const bookingId = bookRes.body.booking.id;

      const cancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${otherCustomer.token}`);

      expect(cancelRes.status).toBe(403);
      expect(typeof cancelRes.body.message).toBe('string');
    });

    it('rejects cancellation after the event has started with HTTP 409', async () => {
      const customer = await seedUser('c1@example.com');
      const eventId = await seedEvent({
        eventDatetime: '2026-12-28T19:00:00.000Z',
        totalCapacity: 20,
        availableSeats: 20,
      });

      const bookRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${customer.token}`)
        .send({ tickets: 2 });
      const bookingId = bookRes.body.booking.id;

      // Move event start into the past
      await pool.query(
        `UPDATE events SET event_datetime = '2025-01-01T10:00:00.000Z' WHERE id = $1`,
        [eventId]
      );

      const cancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${customer.token}`);

      expect(cancelRes.status).toBe(409);
      expect(typeof cancelRes.body.message).toBe('string');
    });

    it('returns HTTP 404 for a nonexistent booking and HTTP 401 when unauthenticated', async () => {
      const customer = await seedUser('c1@example.com');

      const unauthRes = await request(app).post('/api/bookings/1/cancel');
      expect(unauthRes.status).toBe(401);

      const missingRes = await request(app)
        .post('/api/bookings/999999/cancel')
        .set('Authorization', `Bearer ${customer.token}`);
      expect(missingRes.status).toBe(404);
    });

    it('rolls back booking cancellation if seat restoration fails within the transaction', async () => {
      const customer = await seedUser('c1@example.com');
      const eventId = await seedEvent({ totalCapacity: 20, availableSeats: 20 });

      const bookRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${customer.token}`)
        .send({ tickets: 3 });
      const bookingId = bookRes.body.booking.id;

      await pool.query(`
        CREATE OR REPLACE FUNCTION fail_event_seat_restore_test() RETURNS TRIGGER AS $fn$
        BEGIN
          RAISE EXCEPTION 'Simulated seat restoration failure';
        END;
        $fn$ LANGUAGE plpgsql;

        DROP TRIGGER IF EXISTS trg_fail_event_seat_restore_test ON events;
        CREATE TRIGGER trg_fail_event_seat_restore_test
          BEFORE UPDATE ON events
          FOR EACH ROW
          EXECUTE FUNCTION fail_event_seat_restore_test();
      `);

      try {
        const cancelRes = await request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${customer.token}`);

        expect(cancelRes.status).toBe(500);
        expect(cancelRes.body).toEqual({ message: 'Internal server error' });

        const bookingCheck = await pool.query<{ status: string; cancelled_at: Date | null }>(
          'SELECT status, cancelled_at FROM bookings WHERE id = $1',
          [bookingId]
        );
        expect(bookingCheck.rows[0].status).toBe('CONFIRMED');
        expect(bookingCheck.rows[0].cancelled_at).toBeNull();
      } finally {
        await pool.query(`
          DROP TRIGGER IF EXISTS trg_fail_event_seat_restore_test ON events;
          DROP FUNCTION IF EXISTS fail_event_seat_restore_test();
        `);
      }
    });
  });

  describe('Event-Booking integrity', () => {
    it('cancels associated confirmed bookings while preserving historical records when an admin deletes an event', async () => {
      const admin = await seedUser('admin@example.com', 'ADMIN');
      const customer = await seedUser('c1@example.com');
      const eventId = await seedEvent({ ticketPrice: 120, totalCapacity: 50, availableSeats: 50 });

      const bookRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${customer.token}`)
        .send({ tickets: 2 });
      expect(bookRes.status).toBe(201);
      const bookingId = bookRes.body.booking.id;

      const deleteRes = await request(app)
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${admin.token}`);
      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.event.status).toBe('CANCELLED');

      const bookingCheck = await pool.query<{
        status: string;
        cancelled_at: Date | null;
        quantity: number;
        total_amount: string;
      }>('SELECT status, cancelled_at, quantity, total_amount FROM bookings WHERE id = $1', [
        bookingId,
      ]);
      expect(bookingCheck.rows).toHaveLength(1);
      expect(bookingCheck.rows[0].status).toBe('CANCELLED');
      expect(bookingCheck.rows[0].cancelled_at).toBeInstanceOf(Date);
      expect(bookingCheck.rows[0].quantity).toBe(2);
      expect(Number(bookingCheck.rows[0].total_amount)).toBe(240);
    });

    it('rejects reducing event capacity below confirmed ticket quantities', async () => {
      const admin = await seedUser('admin@example.com', 'ADMIN');
      const customer = await seedUser('c1@example.com');
      const eventId = await seedEvent({ totalCapacity: 100, availableSeats: 100 });

      const bookRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${customer.token}`)
        .send({ tickets: 40 });
      expect(bookRes.status).toBe(201);

      const updateRes = await request(app)
        .put(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'EVT-01',
          name: 'Live Concert',
          category: 'concert',
          venue: 'Main Arena',
          eventDatetime: '2026-12-28T19:00:00.000Z',
          ticketPrice: 100,
          totalCapacity: 30,
        });

      expect(updateRes.status).toBe(409);
      expect(typeof updateRes.body.message).toBe('string');

      const eventCheck = await pool.query<{ total_capacity: number; available_seats: number }>(
        'SELECT total_capacity, available_seats FROM events WHERE id = $1',
        [eventId]
      );
      expect(eventCheck.rows[0].total_capacity).toBe(100);
      expect(eventCheck.rows[0].available_seats).toBe(60);
    });
  });
});
