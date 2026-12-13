import type { Request, Response } from 'express';
import { eventsService, type CreateEventInput } from './events.service.js';

export class EventsController {
  async create(req: Request, res: Response): Promise<void> {
    const body: CreateEventInput =
      typeof req.body === 'object' && req.body !== null ? (req.body as CreateEventInput) : {};

    const event = await eventsService.createEvent(body);
    res.status(201).json({ event });
  }
}

export const eventsController = new EventsController();
