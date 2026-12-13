import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from './app.js';
import { env, resolveDatabaseUrl } from './config/env.js';
import { pool } from './db/pool.js';

describe('Health endpoint & test database isolation', () => {
  const app = createApp();

  afterAll(async () => {
    await pool.end();
  });

  it('uses the isolated test database when running tests', () => {
    expect(env.nodeEnv).toBe('test');
    expect(env.databaseUrl).toContain('ticket_booking_test');
    expect(env.databaseUrl).not.toContain('ticket_booking_dev');
  });

  it('refuses to fall back to the development database in test mode', () => {
    expect(() =>
      resolveDatabaseUrl('test', { DATABASE_URL: 'postgresql://localhost:5432/ticket_booking_dev' })
    ).toThrow('TEST_DATABASE_URL must be set when NODE_ENV=test');

    expect(() =>
      resolveDatabaseUrl('test', {
        DATABASE_URL: 'postgresql://localhost:5432/ticket_booking_dev',
        TEST_DATABASE_URL: 'postgresql://localhost:5432/ticket_booking_dev',
      })
    ).toThrow('TEST_DATABASE_URL must not match DATABASE_URL');

    expect(() =>
      resolveDatabaseUrl('test', {
        TEST_DATABASE_URL: 'postgresql://localhost:5432/ticket_booking_dev?sslmode=disable',
      })
    ).toThrow('Tests must not connect to the development database');
  });

  it('GET /api/health returns 200 and confirms database connectivity', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ok',
      database: 'connected',
    });
  });
});
