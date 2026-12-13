import { pool } from '../db/pool.js';
import { AppError } from '../middleware/errorHandler.js';

export type UserRole = 'CUSTOMER' | 'ADMIN';

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

export interface UserWithPassword extends PublicUser {
  passwordHash: string;
}

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
}

export class AuthRepository {
  async createUser(input: CreateUserInput): Promise<PublicUser> {
    try {
      const result = await pool.query<{
        id: string;
        name: string;
        email: string;
        role: UserRole;
      }>(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name, email, role`,
        [input.name, input.email, input.passwordHash, input.role]
      );

      const row = result.rows[0];
      return {
        id: Number(row.id),
        name: row.name,
        email: row.email,
        role: row.role,
      };
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === '23505'
      ) {
        throw new AppError('An account with this email already exists', 409);
      }
      throw error;
    }
  }

  async findByEmail(email: string): Promise<UserWithPassword | null> {
    const result = await pool.query<{
      id: string;
      name: string;
      email: string;
      password_hash: string;
      role: UserRole;
    }>(
      `SELECT id, name, email, password_hash, role
       FROM users
       WHERE email = $1`,
      [email]
    );

    const row = result.rows[0];
    if (!row) {
      return null;
    }

    return {
      id: Number(row.id),
      name: row.name,
      email: row.email,
      passwordHash: row.password_hash,
      role: row.role,
    };
  }
}

export const authRepository = new AuthRepository();
