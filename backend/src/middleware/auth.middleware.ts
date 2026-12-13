import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { UserRole } from '../auth/auth.repository.js';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

export interface AuthenticatedUser {
  id: number;
  role: UserRole;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthenticatedUser;
  }
}

interface TokenPayload extends jwt.JwtPayload {
  userId?: unknown;
  role?: unknown;
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next(new AppError('Authentication required', 401));
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next(new AppError('Authentication required', 401));
    return;
  }

  try {
    const decoded = jwt.verify(token, env.jwtSecret) as TokenPayload;
    const rawId = decoded.userId ?? (decoded.sub ? Number(decoded.sub) : undefined);
    const role = decoded.role;

    if (
      typeof rawId !== 'number' ||
      !Number.isInteger(rawId) ||
      (role !== 'CUSTOMER' && role !== 'ADMIN')
    ) {
      next(new AppError('Invalid or expired token', 401));
      return;
    }

    req.user = { id: rawId, role };
    next();
  } catch {
    next(new AppError('Invalid or expired token', 401));
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required', 401));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError('Forbidden', 403));
      return;
    }

    next();
  };
}
