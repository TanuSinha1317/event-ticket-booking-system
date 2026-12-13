import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../app.js';
import { pool } from '../db/pool.js';
import { seedAdmin } from '../db/seedAdmin.js';

async function resetTablesIfPresent(): Promise<void> {
  await pool.query(`
    DO $$
    BEGIN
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

describe('POST /api/events — event creation (Admin only)', () => {
  const app = createApp();
  const validEventPayload = {
    eventCode: 'CONF-2026-01',
    name: 'Tech Summit 2026',
    category: 'conference',
    venue: 'Convention Center',
    description: 'Annual technology conference',
    organizerName: 'Incubyte',
    city: 'Pune',
    eventDatetime: '2026-12-25T18:00:00.000Z',
    ticketPrice: 499.99,
    totalCapacity: 100,
  };

  beforeEach(async () => {
    await resetTablesIfPresent();
    await seedAdmin({
      name: 'System Admin',
      email: 'admin@ticketbooking.local',
      password: 'AdminPassword123!',
    });
  });

  afterAll(async () => {
    await pool.end();
  });

  it('creates an event when requested by an authenticated ADMIN, generates a unique public Event ID, sets availableSeats = totalCapacity, and persists in PostgreSQL', async () => {
    const adminToken = createAuthToken(1, 'ADMIN');

    const response = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(validEventPayload);

    expect(response.status).toBe(201);
    expect(response.body.event).toEqual({
      id: expect.any(Number),
      eventId: expect.stringMatching(/^EVT\d{6,}$/),
      eventCode: 'CONF-2026-01',
      name: 'Tech Summit 2026',
      category: 'conference',
      venue: 'Convention Center',
      description: 'Annual technology conference',
      organizerName: 'Incubyte',
      city: 'Pune',
      eventDatetime: '2026-12-25T18:00:00.000Z',
      ticketPrice: 499.99,
      totalCapacity: 100,
      availableSeats: 100,
      status: 'ACTIVE',
    });

    const dbResult = await pool.query(
      `SELECT id, event_id, event_code, name, category, venue, description, organizer_name, city,
              event_datetime, ticket_price, total_capacity, available_seats, status
       FROM events
       WHERE event_code = $1`,
      ['CONF-2026-01']
    );

    expect(dbResult.rows).toHaveLength(1);
    const storedEvent = dbResult.rows[0];
    expect(storedEvent.event_id).toBe(response.body.event.eventId);
    expect(storedEvent.name).toBe('Tech Summit 2026');
    expect(storedEvent.category).toBe('conference');
    expect(storedEvent.venue).toBe('Convention Center');
    expect(Number(storedEvent.ticket_price)).toBe(499.99);
    expect(storedEvent.total_capacity).toBe(100);
    expect(storedEvent.available_seats).toBe(100);
    expect(storedEvent.status).toBe('ACTIVE');
  });

  it('generates distinct public Event IDs across multiple created events', async () => {
    const adminToken = createAuthToken(1, 'ADMIN');

    const first = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(validEventPayload);

    const second = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        ...validEventPayload,
        eventCode: 'CONF-2026-02',
        name: 'Tech Summit Day 2',
      });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(first.body.event.eventId).not.toBe(second.body.event.eventId);
  });

  it('rejects unauthenticated requests with HTTP 401', async () => {
    const response = await request(app).post('/api/events').send(validEventPayload);

    expect(response.status).toBe(401);
    expect(typeof response.body.message).toBe('string');
  });

  it('rejects CUSTOMER requests with HTTP 403', async () => {
    const customerToken = createAuthToken(2, 'CUSTOMER');

    const response = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(validEventPayload);

    expect(response.status).toBe(403);
    expect(typeof response.body.message).toBe('string');
  });

  it('validates mandatory event fields and returns HTTP 400 when missing or empty', async () => {
    const adminToken = createAuthToken(1, 'ADMIN');
    const invalidPayloads = [
      { ...validEventPayload, eventCode: undefined },
      { ...validEventPayload, eventCode: '   ' },
      { ...validEventPayload, name: undefined },
      { ...validEventPayload, name: '' },
      { ...validEventPayload, category: undefined },
      { ...validEventPayload, venue: undefined },
      { ...validEventPayload, eventDatetime: undefined },
      { ...validEventPayload, eventDatetime: 'not-a-date' },
      { ...validEventPayload, ticketPrice: undefined },
      { ...validEventPayload, totalCapacity: undefined },
    ];

    for (const payload of invalidPayloads) {
      const response = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(payload);

      expect(response.status).toBe(400);
      expect(typeof response.body.message).toBe('string');
    }
  });

  it('validates ticket price (nonnegative) and seat capacity (positive integer >= 1)', async () => {
    const adminToken = createAuthToken(1, 'ADMIN');

    const invalidNumericPayloads = [
      { ...validEventPayload, ticketPrice: -10 },
      { ...validEventPayload, ticketPrice: 'free' },
      { ...validEventPayload, totalCapacity: 0 },
      { ...validEventPayload, totalCapacity: -5 },
      { ...validEventPayload, totalCapacity: 10.5 },
    ];

    for (const payload of invalidNumericPayloads) {
      const response = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(payload);

      expect(response.status).toBe(400);
      expect(typeof response.body.message).toBe('string');
    }
  });

  it('rejects duplicate event codes with HTTP 409', async () => {
    const adminToken = createAuthToken(1, 'ADMIN');

    const first = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(validEventPayload);
    expect(first.status).toBe(201);

    const duplicate = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        ...validEventPayload,
        name: 'Different Name Same Code',
      });

    expect(duplicate.status).toBe(409);
    expect(typeof duplicate.body.message).toBe('string');
  });
});
