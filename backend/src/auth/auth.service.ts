import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { authRepository, type PublicUser } from './auth.repository.js';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

export interface RegisterCustomerInput {
  name?: unknown;
  email?: unknown;
  password?: unknown;
  role?: unknown;
}

export interface LoginInput {
  email?: unknown;
  password?: unknown;
}

export interface LoginResult {
  token: string;
  user: PublicUser;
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

  async login(input: LoginInput): Promise<LoginResult> {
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

    const userRecord = await authRepository.findByEmail(normalizedEmail);
    if (!userRecord || !(await bcrypt.compare(input.password, userRecord.passwordHash))) {
      throw new AppError('Invalid email or password', 401);
    }

    const user: PublicUser = {
      id: userRecord.id,
      name: userRecord.name,
      email: userRecord.email,
      role: userRecord.role,
    };

    const token = jwt.sign({ userId: user.id, role: user.role }, env.jwtSecret, {
      subject: String(user.id),
      expiresIn: '1h',
    });

    return { token, user };
  }
}

export const authService = new AuthService();
