import bcrypt from 'bcryptjs';
import { authRepository, type PublicUser } from './auth.repository.js';
import { AppError } from '../middleware/errorHandler.js';

export interface RegisterCustomerInput {
  name?: unknown;
  email?: unknown;
  password?: unknown;
  role?: unknown;
}

const BCRYPT_ROUNDS = 10;
const BCRYPT_MAX_BYTES = 72;
const MIN_PASSWORD_LENGTH = 8;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class AuthService {
  async registerCustomer(input: RegisterCustomerInput): Promise<PublicUser> {
    if (input.role !== undefined && input.role !== 'CUSTOMER') {
      throw new AppError('Unauthorized role assignment', 400);
    }

    if (typeof input.name !== 'string' || input.name.trim().length === 0) {
      throw new AppError('Name is required', 400);
    }

    if (typeof input.email !== 'string' || input.email.trim().length === 0) {
      throw new AppError('Email is required', 400);
    }

    const normalizedEmail = input.email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      throw new AppError('Invalid email address', 400);
    }

    if (typeof input.password !== 'string' || input.password.length === 0) {
      throw new AppError('Password is required', 400);
    }

    if (input.password.length < MIN_PASSWORD_LENGTH) {
      throw new AppError('Password must be at least 8 characters long', 400);
    }

    if (Buffer.byteLength(input.password, 'utf8') > BCRYPT_MAX_BYTES) {
      throw new AppError('Password must not exceed 72 bytes', 400);
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

    return authRepository.createUser({
      name: input.name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'CUSTOMER',
    });
  }
}

export const authService = new AuthService();
