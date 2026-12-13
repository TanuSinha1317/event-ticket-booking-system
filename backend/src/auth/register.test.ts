import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../app.js';
import { pool } from '../db/pool.js';

async function resetUsersTableIfPresent(): Promise<void> {
  await pool.query(`
    DO $$
    BEGIN
      IF to_regclass('public.users') IS NOT NULL THEN
        TRUNCATE TABLE users RESTART IDENTITY CASCADE;
      END IF;
    END $$;
  `);
}

describe('POST /api/auth/register — customer registration & secure persistence', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetUsersTableIfPresent();
  });

  afterAll(async () => {
    await pool.end();
  });

  it('registers a new customer, hashes the password with BCrypt, and excludes password fields from the response', async () => {
    const plainPassword = 'password123';

    const response = await request(app).post('/api/auth/register').send({
      name: 'Test Customer',
      email: 'customer@example.com',
      password: plainPassword,
    });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      user: {
        id: expect.any(Number),
        name: 'Test Customer',
        email: 'customer@example.com',
        role: 'CUSTOMER',
      },
    });
    expect(response.body.user).not.toHaveProperty('password');
    expect(response.body.user).not.toHaveProperty('password_hash');

    const dbResult = await pool.query(
      'SELECT id, name, email, password_hash, role, created_at, updated_at FROM users WHERE email = $1',
      ['customer@example.com']
    );

    expect(dbResult.rows).toHaveLength(1);
    const storedUser = dbResult.rows[0];
    expect(storedUser.name).toBe('Test Customer');
    expect(storedUser.email).toBe('customer@example.com');
    expect(storedUser.role).toBe('CUSTOMER');
    expect(storedUser.password_hash).not.toBe(plainPassword);
    expect(storedUser.password_hash).toMatch(/^\$2[aby]\$\d{2}\$.{53}$/);
    expect(await bcrypt.compare(plainPassword, storedUser.password_hash)).toBe(true);
    expect(storedUser.created_at).toBeInstanceOf(Date);
    expect(storedUser.updated_at).toBeInstanceOf(Date);
  });

  it('normalizes email by trimming whitespace and converting to lowercase before storage', async () => {
    const response = await request(app).post('/api/auth/register').send({
      name: 'Normalized User',
      email: '  User.Name@Example.COM  ',
      password: 'password123',
    });

    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe('user.name@example.com');

    const dbResult = await pool.query('SELECT email FROM users WHERE email = $1', [
      'user.name@example.com',
    ]);
    expect(dbResult.rows).toHaveLength(1);
  });

  it('rejects an invalid email address with HTTP 400 and creates no database record', async () => {
    const response = await request(app).post('/api/auth/register').send({
      name: 'Test Customer',
      email: 'not-an-email',
      password: 'password123',
    });

    expect(response.status).toBe(400);
    expect(typeof response.body.message).toBe('string');
    expect(response.body.message.length).toBeGreaterThan(0);

    const countResult = await pool.query<{ count: string }>('SELECT COUNT(*) AS count FROM users');
    expect(Number(countResult.rows[0].count)).toBe(0);
  });

  it('rejects missing or empty mandatory fields with HTTP 400 and creates no database record', async () => {
    const payloads = [
      { email: 'customer@example.com', password: 'password123' },
      { name: '   ', email: 'customer@example.com', password: 'password123' },
      { name: 'Test Customer', password: 'password123' },
      { name: 'Test Customer', email: '   ', password: 'password123' },
      { name: 'Test Customer', email: 'customer@example.com' },
      { name: 'Test Customer', email: 'customer@example.com', password: '' },
    ];

    for (const payload of payloads) {
      const response = await request(app).post('/api/auth/register').send(payload);
      expect(response.status).toBe(400);
      expect(typeof response.body.message).toBe('string');
      expect(response.body.message.length).toBeGreaterThan(0);
    }

    const countResult = await pool.query<{ count: string }>('SELECT COUNT(*) AS count FROM users');
    expect(Number(countResult.rows[0].count)).toBe(0);
  });

  it('rejects a password shorter than 8 characters with HTTP 400 and creates no database record', async () => {
    const response = await request(app).post('/api/auth/register').send({
      name: 'Test Customer',
      email: 'customer@example.com',
      password: 'short7!',
    });

    expect(response.status).toBe(400);
    expect(typeof response.body.message).toBe('string');
    expect(response.body.message.length).toBeGreaterThan(0);

    const countResult = await pool.query<{ count: string }>('SELECT COUNT(*) AS count FROM users');
    expect(Number(countResult.rows[0].count)).toBe(0);
  });

  it('rejects duplicate email registration (including normalized duplicates) with HTTP 409', async () => {
    const firstResponse = await request(app).post('/api/auth/register').send({
      name: 'First Customer',
      email: 'customer@example.com',
      password: 'password123',
    });
    expect(firstResponse.status).toBe(201);

    const duplicateResponse = await request(app).post('/api/auth/register').send({
      name: 'Second Customer',
      email: '  CUSTOMER@Example.COM  ',
      password: 'password456',
    });

    expect(duplicateResponse.status).toBe(409);
    expect(typeof duplicateResponse.body.message).toBe('string');
    expect(duplicateResponse.body.message.length).toBeGreaterThan(0);

    const countResult = await pool.query<{ count: string }>('SELECT COUNT(*) AS count FROM users');
    expect(Number(countResult.rows[0].count)).toBe(1);
  });

  it('rejects unauthorized ADMIN role assignment with HTTP 400 and creates no database record', async () => {
    const response = await request(app).post('/api/auth/register').send({
      name: 'Malicious User',
      email: 'admin-attempt@example.com',
      password: 'password123',
      role: 'ADMIN',
    });

    expect(response.status).toBe(400);
    expect(typeof response.body.message).toBe('string');
    expect(response.body.message.length).toBeGreaterThan(0);

    const countResult = await pool.query<{ count: string }>('SELECT COUNT(*) AS count FROM users');
    expect(Number(countResult.rows[0].count)).toBe(0);
  });

  it('rejects a password exceeding BCrypt 72-byte limit with HTTP 400 and creates no database record', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Test Customer',
        email: 'customer@example.com',
        password: 'a'.repeat(73),
      });

    expect(response.status).toBe(400);
    expect(typeof response.body.message).toBe('string');
    expect(response.body.message.length).toBeGreaterThan(0);

    const countResult = await pool.query<{ count: string }>('SELECT COUNT(*) AS count FROM users');
    expect(Number(countResult.rows[0].count)).toBe(0);
  });

  it('rejects malformed JSON request bodies with HTTP 400 and creates no database record', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"name": "Broken"');

    expect(response.status).toBe(400);
    expect(typeof response.body.message).toBe('string');
    expect(response.body.message.length).toBeGreaterThan(0);

    const countResult = await pool.query<{ count: string }>('SELECT COUNT(*) AS count FROM users');
    expect(Number(countResult.rows[0].count)).toBe(0);
  });
});
