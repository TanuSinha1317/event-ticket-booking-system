import { runMigrations } from '../db/migrate.js';
import { pool } from '../db/pool.js';

export async function setup(): Promise<void> {
  await runMigrations();
  await pool.end();
}
