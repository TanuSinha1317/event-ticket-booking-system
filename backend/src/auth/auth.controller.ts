import type { Request, Response } from 'express';
import { authService } from './auth.service.js';

export class AuthController {
  async register(req: Request, res: Response): Promise<void> {
    const { name, email, password } = req.body as {
      name: string;
      email: string;
      password: string;
    };

    const user = await authService.registerCustomer({ name, email, password });
    res.status(201).json({ user });
  }
}

export const authController = new AuthController();
