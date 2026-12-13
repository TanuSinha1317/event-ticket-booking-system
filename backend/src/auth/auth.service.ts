import bcrypt from 'bcryptjs';
import { authRepository, type PublicUser } from './auth.repository.js';

export interface RegisterCustomerInput {
  name: string;
  email: string;
  password: string;
}

const BCRYPT_ROUNDS = 10;

export class AuthService {
  async registerCustomer(input: RegisterCustomerInput): Promise<PublicUser> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

    return authRepository.createUser({
      name: input.name,
      email: normalizedEmail,
      passwordHash,
      role: 'CUSTOMER',
    });
  }
}

export const authService = new AuthService();
