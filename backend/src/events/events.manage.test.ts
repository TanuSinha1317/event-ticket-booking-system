import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../app.js';
import { pool } from '../db/pool.js';
import { seedAdmin } from '../db/seedAdmin.js';

interface CreatedEvent {
  id: number;
  eventId: string;
  eventCode: string;
  name: string;
  category: string;
  venue: string;
  description: string | null;
  organizerName: string | null;
  city: string | null;
  eventDatetime: string;
  ticketPrice: number;
  totalCapacity: number;
  availableSeats: number;
  status: string;
}

function createAuthToken(userId: number, role: 'ADMIN' | 'CUSTOMER'): string {
  const secret = process.env.JWT_SECRET ?? 'test-jwt-secret-for-vitest-only';
  return jwt.sign({ userId, role }, secret, {
    subject: String(userId),
    expiresIn: '1h',
  });
}

async function createSampleEvent(
  app: ReturnType<typeof createApp>,
  adminToken: string,
  overrides: Partial<{
    eventCode: string;
    name: string;
    category: string;
    venue: string;
    eventDatetime: string;
    ticketPrice: number;
    totalCapacity: number;
  }> = {}
): Promise<CreatedEvent> {
  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      eventCode: overrides.eventCode ?? 'EVT-CODE-1',
      name: overrides.name ?? 'Original Concert',
      category: overrides.category ?? 'concert',
      venue: overrides.venue ?? 'Main Arena',
      description: 'Original description',
      organizerName: 'Live Org',
      city: 'Mumbai',
      eventDatetime: overrides.eventDatetime ?? '2026-12-28T19:00:00.000Z',
      ticketPrice: overrides.ticketPrice ?? 250,
      totalCapacity: overrides.totalCapacity ?? 100,
    });

  expect(response.status).toBe(201);
  return response.body.event as CreatedEvent;
}

describe('Event management — PUT /api/events/:id, DELETE /api/events/:id, POST /api/events/:id/add-seats', () => {
  const app = createApp();
  let adminToken: string;
  let customerToken: string;

  beforeEach(async () => {
    await pool.query('TRUNCATE TABLE events, users RESTART IDENTITY CASCADE');
    await seedAdmin({
      name: 'System Admin',
      email: 'admin@ticketbooking.local',
      password: 'AdminPassword123!',
    });
    adminToken = createAuthToken(1, 'ADMIN');
    customerToken = createAuthToken(2, 'CUSTOMER');
  });

  afterAll(async () => {
    await pool.end();
  });

  describe('PUT /api/events/:id', () => {
    it('updates event details by ADMIN while preserving permanent eventId', async () => {
      const created = await createSampleEvent(app, adminToken);

      const response = await request(app)
        .put(`/api/events/${created.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventId: 'EVT999999',
          eventCode: 'EVT-CODE-1-UPDATED',
          name: 'Updated Concert',
          category: 'conference',
          venue: 'Grand Hall',
          description: 'Updated description',
          organizerName: 'New Org',
          city: 'Delhi',
          eventDatetime: '2026-12-30T20:00:00.000Z',
          ticketPrice: 350,
          totalCapacity: 120,
        });

      expect(response.status).toBe(200);
      expect(response.body.event).toEqual({
        id: created.id,
        eventId: created.eventId,
        eventCode: 'EVT-CODE-1-UPDATED',
        name: 'Updated Concert',
        category: 'conference',
        venue: 'Grand Hall',
        description: 'Updated description',
        organizerName: 'New Org',
        city: 'Delhi',
        eventDatetime: '2026-12-30T20:00:00.000Z',
        ticketPrice: 350,
        totalCapacity: 120,
        availableSeats: 120,
        status: 'ACTIVE',
      });

      const dbResult = await pool.query(
        'SELECT event_id, event_code, name, venue, ticket_price, total_capacity FROM events WHERE id = $1',
        [created.id]
      );
      expect(dbResult.rows[0].event_id).toBe(created.eventId);
      expect(dbResult.rows[0].event_code).toBe('EVT-CODE-1-UPDATED');
      expect(dbResult.rows[0].name).toBe('Updated Concert');
      expect(Number(dbResult.rows[0].ticket_price)).toBe(350);
    });

    it('rejects duplicate event codes on update with HTTP 409', async () => {
      await createSampleEvent(app, adminToken, { eventCode: 'CODE-A' });
      const second = await createSampleEvent(app, adminToken, { eventCode: 'CODE-B' });

      const response = await request(app)
        .put(`/api/events/${second.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'CODE-A',
          name: 'Updated Name',
          category: 'concert',
          venue: 'Main Arena',
          eventDatetime: '2026-12-28T19:00:00.000Z',
          ticketPrice: 250,
          totalCapacity: 100,
        });

      expect(response.status).toBe(409);
      expect(typeof response.body.message).toBe('string');
    });

    it('rejects invalid field values on update with HTTP 400', async () => {
      const created = await createSampleEvent(app, adminToken);

      const invalidPayloads = [
        {
          eventCode: '',
          name: 'Updated',
          category: 'concert',
          venue: 'Main Arena',
          eventDatetime: '2026-12-28T19:00:00.000Z',
          ticketPrice: 250,
          totalCapacity: 100,
        },
        {
          eventCode: 'EVT-CODE-1',
          name: 'Updated',
          category: 'concert',
          venue: 'Main Arena',
          eventDatetime: 'invalid-date',
          ticketPrice: 250,
          totalCapacity: 100,
        },
        {
          eventCode: 'EVT-CODE-1',
          name: 'Updated',
          category: 'concert',
          venue: 'Main Arena',
          eventDatetime: '2026-12-28T19:00:00.000Z',
          ticketPrice: -5,
          totalCapacity: 100,
        },
        {
          eventCode: 'EVT-CODE-1',
          name: 'Updated',
          category: 'concert',
          venue: 'Main Arena',
          eventDatetime: '2026-12-28T19:00:00.000Z',
          ticketPrice: 250,
          totalCapacity: 0,
        },
      ];

      for (const payload of invalidPayloads) {
        const response = await request(app)
          .put(`/api/events/${created.id}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send(payload);

        expect(response.status).toBe(400);
        expect(typeof response.body.message).toBe('string');
      }
    });

    it('returns HTTP 404 when updating a nonexistent event', async () => {
      const response = await request(app)
        .put('/api/events/999999')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'MISSING',
          name: 'Missing Event',
          category: 'concert',
          venue: 'Main Arena',
          eventDatetime: '2026-12-28T19:00:00.000Z',
          ticketPrice: 100,
          totalCapacity: 50,
        });

      expect(response.status).toBe(404);
      expect(typeof response.body.message).toBe('string');
    });

    it('rejects unauthenticated (401) and CUSTOMER (403) requests to update an event', async () => {
      const created = await createSampleEvent(app, adminToken);

      const unauth = await request(app).put(`/api/events/${created.id}`).send({});
      expect(unauth.status).toBe(401);

      const customer = await request(app)
        .put(`/api/events/${created.id}`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({});
      expect(customer.status).toBe(403);
    });
  });

  describe('DELETE /api/events/:id', () => {
    it('soft deletes an event by ADMIN and preserves the record in PostgreSQL', async () => {
      const created = await createSampleEvent(app, adminToken);

      const response = await request(app)
        .delete(`/api/events/${created.id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.event.id).toBe(created.id);
      expect(response.body.event.status).toBe('CANCELLED');

      const dbResult = await pool.query('SELECT id, status FROM events WHERE id = $1', [
        created.id,
      ]);
      expect(dbResult.rows).toHaveLength(1);
      expect(dbResult.rows[0].status).toBe('CANCELLED');
    });

    it('returns HTTP 404 when deleting a nonexistent event', async () => {
      const response = await request(app)
        .delete('/api/events/999999')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(404);
      expect(typeof response.body.message).toBe('string');
    });

    it('rejects unauthenticated (401) and CUSTOMER (403) requests to delete an event', async () => {
      const created = await createSampleEvent(app, adminToken);

      const unauth = await request(app).delete(`/api/events/${created.id}`);
      expect(unauth.status).toBe(401);

      const customer = await request(app)
        .delete(`/api/events/${created.id}`)
        .set('Authorization', `Bearer ${customerToken}`);
      expect(customer.status).toBe(403);
    });
  });

  describe('POST /api/events/:id/add-seats', () => {
    it('adds seats by ADMIN and increases both totalCapacity and availableSeats', async () => {
      const created = await createSampleEvent(app, adminToken, { totalCapacity: 100 });

      const response = await request(app)
        .post(`/api/events/${created.id}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 50 });

      expect(response.status).toBe(200);
      expect(response.body.event.totalCapacity).toBe(150);
      expect(response.body.event.availableSeats).toBe(150);

      const dbResult = await pool.query(
        'SELECT total_capacity, available_seats FROM events WHERE id = $1',
        [created.id]
      );
      expect(dbResult.rows[0].total_capacity).toBe(150);
      expect(dbResult.rows[0].available_seats).toBe(150);
    });

    it('rejects zero, negative, and fractional seat quantities with HTTP 400', async () => {
      const created = await createSampleEvent(app, adminToken, { totalCapacity: 100 });

      for (const invalidSeats of [0, -10, 5.5, '50', null]) {
        const response = await request(app)
          .post(`/api/events/${created.id}/add-seats`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ seats: invalidSeats });

        expect(response.status).toBe(400);
        expect(typeof response.body.message).toBe('string');
      }
    });

    it('returns HTTP 404 when adding seats to a nonexistent event', async () => {
      const response = await request(app)
        .post('/api/events/999999/add-seats')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 50 });

      expect(response.status).toBe(404);
      expect(typeof response.body.message).toBe('string');
    });

    it('rejects unauthenticated (401) and CUSTOMER (403) requests to add seats', async () => {
      const created = await createSampleEvent(app, adminToken);

      const unauth = await request(app)
        .post(`/api/events/${created.id}/add-seats`)
        .send({ seats: 50 });
      expect(unauth.status).toBe(401);

      const customer = await request(app)
        .post(`/api/events/${created.id}/add-seats`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ seats: 50 });
      expect(customer.status).toBe(403);
    });
  });
});
