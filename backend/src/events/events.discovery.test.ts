import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../app.js';
import { pool } from '../db/pool.js';
import { seedAdmin } from '../db/seedAdmin.js';

function createAuthToken(userId: number, role: 'ADMIN' | 'CUSTOMER'): string {
  const secret = process.env.JWT_SECRET ?? 'test-jwt-secret-for-vitest-only';
  return jwt.sign({ userId, role }, secret, {
    subject: String(userId),
    expiresIn: '1h',
  });
}

async function insertTestEvent(overrides: {
  eventId: string;
  eventCode: string;
  name: string;
  category: string;
  venue: string;
  eventDatetime: string;
  ticketPrice: number;
  totalCapacity: number;
  availableSeats: number;
  status?: 'ACTIVE' | 'CANCELLED';
}): Promise<void> {
  await pool.query(
    `INSERT INTO events (
       event_id, event_code, name, category, venue,
       event_datetime, ticket_price, total_capacity, available_seats, status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      overrides.eventId,
      overrides.eventCode,
      overrides.name,
      overrides.category,
      overrides.venue,
      overrides.eventDatetime,
      overrides.ticketPrice,
      overrides.totalCapacity,
      overrides.availableSeats,
      overrides.status ?? 'ACTIVE',
    ]
  );
}

describe('Event discovery — GET /api/events & GET /api/events/search', () => {
  const app = createApp();
  let customerToken: string;

  beforeEach(async () => {
    await pool.query('TRUNCATE TABLE events, users RESTART IDENTITY CASCADE');
    await seedAdmin({
      name: 'System Admin',
      email: 'admin@ticketbooking.local',
      password: 'AdminPassword123!',
    });
    customerToken = createAuthToken(2, 'CUSTOMER');

    // Upcoming active events
    await insertTestEvent({
      eventId: 'EVT260001',
      eventCode: 'ROCK-01',
      name: 'Rock Night Live',
      category: 'concert',
      venue: 'Phoenix Arena',
      eventDatetime: '2026-12-20T19:00:00.000Z',
      ticketPrice: 150,
      totalCapacity: 200,
      availableSeats: 50,
    });

    await insertTestEvent({
      eventId: 'EVT260002',
      eventCode: 'TECH-01',
      name: 'Node & TypeScript Conf',
      category: 'conference',
      venue: 'Grand Convention Center',
      eventDatetime: '2026-12-25T09:00:00.000Z',
      ticketPrice: 500,
      totalCapacity: 300,
      availableSeats: 120,
    });

    // Upcoming sold-out event (must remain visible)
    await insertTestEvent({
      eventId: 'EVT260003',
      eventCode: 'SOLDOUT-01',
      name: 'Championship Finals',
      category: 'sports',
      venue: 'National Stadium',
      eventDatetime: '2026-12-28T16:00:00.000Z',
      ticketPrice: 300,
      totalCapacity: 100,
      availableSeats: 0,
    });

    // Past event (must be excluded)
    await insertTestEvent({
      eventId: 'EVT260004',
      eventCode: 'PAST-01',
      name: 'Past Jazz Evening',
      category: 'concert',
      venue: 'Phoenix Arena',
      eventDatetime: '2025-01-10T18:00:00.000Z',
      ticketPrice: 100,
      totalCapacity: 100,
      availableSeats: 80,
    });

    // Cancelled upcoming event (must be excluded)
    await insertTestEvent({
      eventId: 'EVT260005',
      eventCode: 'CANCEL-01',
      name: 'Cancelled Theatre Play',
      category: 'theatre',
      venue: 'City Playhouse',
      eventDatetime: '2026-12-29T18:00:00.000Z',
      ticketPrice: 200,
      totalCapacity: 80,
      availableSeats: 80,
      status: 'CANCELLED',
    });
  });

  afterAll(async () => {
    await pool.end();
  });

  describe('GET /api/events', () => {
    it('returns upcoming active events including sold-out events, excluding past and cancelled events', async () => {
      const response = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body.events)).toBe(true);
      expect(response.body.events).toHaveLength(3);

      const codes = response.body.events.map((e: { eventCode: string }) => e.eventCode);
      expect(codes).toContain('ROCK-01');
      expect(codes).toContain('TECH-01');
      expect(codes).toContain('SOLDOUT-01');
      expect(codes).not.toContain('PAST-01');
      expect(codes).not.toContain('CANCEL-01');
    });

    it('rejects unauthenticated requests with HTTP 401', async () => {
      const response = await request(app).get('/api/events');

      expect(response.status).toBe(401);
      expect(typeof response.body.message).toBe('string');
    });
  });

  describe('GET /api/events/search', () => {
    it('rejects unauthenticated requests with HTTP 401', async () => {
      const response = await request(app).get('/api/events/search?name=Rock');

      expect(response.status).toBe(401);
      expect(typeof response.body.message).toBe('string');
    });

    it('searches upcoming active events by name', async () => {
      const response = await request(app)
        .get('/api/events/search?name=rock')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(response.status).toBe(200);
      expect(response.body.events).toHaveLength(1);
      expect(response.body.events[0].eventCode).toBe('ROCK-01');
    });

    it('filters events by venue and category', async () => {
      const byVenue = await request(app)
        .get('/api/events/search?venue=phoenix')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(byVenue.status).toBe(200);
      expect(byVenue.body.events).toHaveLength(1);
      expect(byVenue.body.events[0].eventCode).toBe('ROCK-01');

      const byCategory = await request(app)
        .get('/api/events/search?category=conference')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(byCategory.status).toBe(200);
      expect(byCategory.body.events).toHaveLength(1);
      expect(byCategory.body.events[0].eventCode).toBe('TECH-01');
    });

    it('filters events by date range', async () => {
      const response = await request(app)
        .get(
          '/api/events/search?startDate=2026-12-24T00:00:00.000Z&endDate=2026-12-26T23:59:59.000Z'
        )
        .set('Authorization', `Bearer ${customerToken}`);

      expect(response.status).toBe(200);
      expect(response.body.events).toHaveLength(1);
      expect(response.body.events[0].eventCode).toBe('TECH-01');
    });

    it('filters events by ticket price range', async () => {
      const response = await request(app)
        .get('/api/events/search?minPrice=200&maxPrice=400')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(response.status).toBe(200);
      expect(response.body.events).toHaveLength(1);
      expect(response.body.events[0].eventCode).toBe('SOLDOUT-01');
    });

    it('combines multiple filters and returns only matching events', async () => {
      const response = await request(app)
        .get(
          '/api/events/search?category=concert&venue=phoenix&minPrice=100&maxPrice=200&startDate=2026-12-19T00:00:00.000Z'
        )
        .set('Authorization', `Bearer ${customerToken}`);

      expect(response.status).toBe(200);
      expect(response.body.events).toHaveLength(1);
      expect(response.body.events[0].eventCode).toBe('ROCK-01');
    });

    it('returns an empty list when no events match', async () => {
      const response = await request(app)
        .get('/api/events/search?name=NonexistentEventXYZ')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ events: [] });
    });

    it('rejects invalid filter values and ranges with HTTP 400', async () => {
      const invalidQueries = [
        'startDate=not-a-date',
        'endDate=not-a-date',
        'startDate=2026-12-30T00:00:00.000Z&endDate=2026-12-20T00:00:00.000Z',
        'minPrice=-10',
        'maxPrice=-5',
        'minPrice=abc',
        'maxPrice=xyz',
        'minPrice=500&maxPrice=100',
      ];

      for (const query of invalidQueries) {
        const response = await request(app)
          .get(`/api/events/search?${query}`)
          .set('Authorization', `Bearer ${customerToken}`);

        expect(response.status).toBe(400);
        expect(typeof response.body.message).toBe('string');
      }
    });
  });
});
