export type UserRole = 'CUSTOMER' | 'ADMIN';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
}

export type AuthEntryMode = 'customer-login' | 'customer-register' | 'admin-login';
