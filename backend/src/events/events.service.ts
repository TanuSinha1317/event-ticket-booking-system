import { eventsRepository, type EventRecord } from './events.repository.js';
import { AppError } from '../middleware/errorHandler.js';

export interface CreateEventInput {
  eventCode?: unknown;
  name?: unknown;
  category?: unknown;
  venue?: unknown;
  description?: unknown;
  organizerName?: unknown;
  city?: unknown;
  eventDatetime?: unknown;
  ticketPrice?: unknown;
  totalCapacity?: unknown;
}

function requireNonEmptyString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AppError(`${fieldName} is required`, 400);
  }
  return value.trim();
}

function parseOptionalString(value: unknown, fieldName: string): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new AppError(`${fieldName} must be a string`, 400);
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export class EventsService {
  async createEvent(input: CreateEventInput): Promise<EventRecord> {
    const eventCode = requireNonEmptyString(input.eventCode, 'eventCode');
    const name = requireNonEmptyString(input.name, 'name');
    const category = requireNonEmptyString(input.category, 'category');
    const venue = requireNonEmptyString(input.venue, 'venue');

    const rawDatetime = requireNonEmptyString(input.eventDatetime, 'eventDatetime');
    const parsedTimestamp = Date.parse(rawDatetime);
    if (!Number.isFinite(parsedTimestamp)) {
      throw new AppError('eventDatetime must be a valid date/time', 400);
    }

    if (
      typeof input.ticketPrice !== 'number' ||
      !Number.isFinite(input.ticketPrice) ||
      input.ticketPrice < 0
    ) {
      throw new AppError('ticketPrice must be a nonnegative number', 400);
    }

    if (
      typeof input.totalCapacity !== 'number' ||
      !Number.isInteger(input.totalCapacity) ||
      input.totalCapacity < 1
    ) {
      throw new AppError('totalCapacity must be a positive integer of at least 1', 400);
    }

    const description = parseOptionalString(input.description, 'description');
    const organizerName = parseOptionalString(input.organizerName, 'organizerName');
    const city = parseOptionalString(input.city, 'city');

    return eventsRepository.createEvent({
      eventCode,
      name,
      category,
      venue,
      description,
      organizerName,
      city,
      eventDatetime: new Date(parsedTimestamp),
      ticketPrice: input.ticketPrice,
      totalCapacity: input.totalCapacity,
    });
  }
}

export const eventsService = new EventsService();
