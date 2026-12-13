import bcrypt from 'bcryptjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './pool.js';
import '../config/env.js';

export interface SeedAdminConfig {
  name?: string;
  email?: string;
  password?: string;
}

const BCRYPT_ROUNDS = 10;

export async function seedAdmin(config: SeedAdminConfig = {}): Promise<void> {
  const name = (config.name ?? process.env.ADMIN_NAME ?? 'System Admin').trim();
  const rawEmail = config.email ?? process.env.ADMIN_EMAIL;
  const password = config.password ?? process.env.ADMIN_PASSWORD;

  if (!rawEmail || rawEmail.trim().length === 0) {
    throw new Error('ADMIN_EMAIL must be set for admin seeding');
  }
  if (!password || password.length === 0) {
    throw new Error('ADMIN_PASSWORD must be set for admin seeding');
  }

  const email = rawEmail.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  await pool.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'ADMIN')
     ON CONFLICT (email) DO NOTHING`,
    [name, email, passwordHash]
  );
}

const __filename = fileURLToPath(import.meta.url);
const isDirectExecution = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectExecution) {
  seedAdmin()
    .then(async () => {
      await pool.end();
    })
    .catch(async (error) => {
      console.error('Admin seeding failed:', error);
      await pool.end();
      process.exit(1);
    });
}
