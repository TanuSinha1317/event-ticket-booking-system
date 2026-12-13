import type { Request, Response } from 'express';
import { authService, type LoginInput, type RegisterCustomerInput } from './auth.service.js';

export class AuthController {
  async register(req: Request, res: Response): Promise<void> {
    const body: RegisterCustomerInput =
      typeof req.body === 'object' && req.body !== null ? (req.body as RegisterCustomerInput) : {};

    const user = await authService.registerCustomer(body);
    res.status(201).json({ user });
  }

  async login(req: Request, res: Response): Promise<void> {
    const body: LoginInput =
      typeof req.body === 'object' && req.body !== null ? (req.body as LoginInput) : {};

    const result = await authService.login(body);
    res.status(200).json(result);
  }
}

export const authController = new AuthController();
