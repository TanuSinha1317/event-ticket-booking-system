import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../app.js';
import { pool } from '../db/pool.js';
import { seedAdmin } from '../db/seedAdmin.js';

describe('Admin seeding', () => {
  const app = createApp();
  const adminConfig = {
    name: 'System Admin',
    email: 'admin@ticketbooking.local',
    password: 'AdminPassword123!',
  };

  beforeEach(async () => {
    await pool.query('TRUNCATE TABLE users RESTART IDENTITY CASCADE');
  });

  afterAll(async () => {
    await pool.end();
  });

  it('creates a predefined ADMIN account with a securely hashed password', async () => {
    await seedAdmin(adminConfig);

    const dbResult = await pool.query(
      'SELECT id, name, email, password_hash, role FROM users WHERE email = $1',
      [adminConfig.email]
    );

    expect(dbResult.rows).toHaveLength(1);
    const admin = dbResult.rows[0];
    expect(admin.name).toBe(adminConfig.name);
    expect(admin.email).toBe(adminConfig.email);
    expect(admin.role).toBe('ADMIN');
    expect(admin.password_hash).not.toBe(adminConfig.password);
    expect(admin.password_hash).toMatch(/^\$2[aby]\$\d{2}\$.{53}$/);
    expect(await bcrypt.compare(adminConfig.password, admin.password_hash)).toBe(true);
  });

  it('does not create duplicate admin accounts when seeding is run repeatedly', async () => {
    await seedAdmin(adminConfig);
    await seedAdmin(adminConfig);

    const countResult = await pool.query<{ count: string }>(
      "SELECT COUNT(*) AS count FROM users WHERE role = 'ADMIN'"
    );
    expect(Number(countResult.rows[0].count)).toBe(1);
  });

  it('allows the seeded admin to log in via POST /api/auth/login', async () => {
    await seedAdmin(adminConfig);

    const response = await request(app).post('/api/auth/login').send({
      email: adminConfig.email,
      password: adminConfig.password,
    });

    expect(response.status).toBe(200);
    expect(typeof response.body.token).toBe('string');
    expect(response.body.user).toEqual({
      id: expect.any(Number),
      name: adminConfig.name,
      email: adminConfig.email,
      role: 'ADMIN',
    });
  });
});
