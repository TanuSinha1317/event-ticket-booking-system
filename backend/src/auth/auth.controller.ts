import type { Request, Response } from 'express';
import { authService, type RegisterCustomerInput } from './auth.service.js';

export class AuthController {
  async register(req: Request, res: Response): Promise<void> {
    const body: RegisterCustomerInput =
      typeof req.body === 'object' && req.body !== null ? (req.body as RegisterCustomerInput) : {};

    const user = await authService.registerCustomer(body);
    res.status(201).json({ user });
  }
}

export const authController = new AuthController();
