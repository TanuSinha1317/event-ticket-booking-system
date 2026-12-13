import { apiRequest } from '../../shared/api';
import type { AuthSession, AuthUser } from './auth.types';

export function registerCustomer(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<{ user: AuthUser }> {
  return apiRequest<{ user: AuthUser }>('/api/auth/register', {
    method: 'POST',
    body: payload,
  });
}

export function loginUser(payload: { email: string; password: string }): Promise<AuthSession> {
  return apiRequest<AuthSession>('/api/auth/login', {
    method: 'POST',
    body: payload,
  });
}
