import type { Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler.js';
import {
  eventsService,
  type AddSeatsInput,
  type CreateEventInput,
  type SearchEventsQuery,
} from './events.service.js';

function parseEventIdParam(rawId: string | string[] | undefined): number {
  const idString = Array.isArray(rawId) ? rawId[0] : rawId;
  const parsed = Number(idString);
  if (!idString || !Number.isInteger(parsed) || parsed < 1) {
    throw new AppError('Invalid event ID', 400);
  }
  return parsed;
}

export class EventsController {
  async create(req: Request, res: Response): Promise<void> {
    const body: CreateEventInput =
      typeof req.body === 'object' && req.body !== null ? (req.body as CreateEventInput) : {};

    const event = await eventsService.createEvent(body);
    res.status(201).json({ event });
  }

  async update(req: Request, res: Response): Promise<void> {
    const id = parseEventIdParam(req.params.id);
    const body: CreateEventInput =
      typeof req.body === 'object' && req.body !== null ? (req.body as CreateEventInput) : {};

    const event = await eventsService.updateEvent(id, body);
    res.status(200).json({ event });
  }

  async remove(req: Request, res: Response): Promise<void> {
    const id = parseEventIdParam(req.params.id);
    const event = await eventsService.deleteEvent(id);
    res.status(200).json({ event });
  }

  async addSeats(req: Request, res: Response): Promise<void> {
    const id = parseEventIdParam(req.params.id);
    const body: AddSeatsInput =
      typeof req.body === 'object' && req.body !== null ? (req.body as AddSeatsInput) : {};

    const event = await eventsService.addSeats(id, body);
    res.status(200).json({ event });
  }

  async list(_req: Request, res: Response): Promise<void> {
    const events = await eventsService.listUpcomingEvents();
    res.status(200).json({ events });
  }

  async search(req: Request, res: Response): Promise<void> {
    const events = await eventsService.searchEvents(req.query as SearchEventsQuery);
    res.status(200).json({ events });
  }
}

export const eventsController = new EventsController();
