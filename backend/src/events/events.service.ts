import {
  eventsRepository,
  type CreateEventRecordInput,
  type EventRecord,
  type SearchEventsFilters,
} from './events.repository.js';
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

export interface AddSeatsInput {
  seats?: unknown;
}

export interface SearchEventsQuery {
  name?: unknown;
  venue?: unknown;
  category?: unknown;
  startDate?: unknown;
  endDate?: unknown;
  minPrice?: unknown;
  maxPrice?: unknown;
}

function parseOptionalFilterString(value: unknown, fieldName: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new AppError(`${fieldName} must be a string`, 400);
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseOptionalFilterDate(value: unknown, fieldName: string): Date | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AppError(`${fieldName} must be a valid date`, 400);
  }
  const parsed = Date.parse(value.trim());
  if (!Number.isFinite(parsed)) {
    throw new AppError(`${fieldName} must be a valid date`, 400);
  }
  return new Date(parsed);
}

function parseOptionalFilterPrice(value: unknown, fieldName: string): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AppError(`${fieldName} must be a nonnegative number`, 400);
  }
  const parsed = Number(value.trim());
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new AppError(`${fieldName} must be a nonnegative number`, 400);
  }
  return parsed;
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

function validateEventPayload(input: CreateEventInput): CreateEventRecordInput {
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

  return {
    eventCode,
    name,
    category,
    venue,
    description: parseOptionalString(input.description, 'description'),
    organizerName: parseOptionalString(input.organizerName, 'organizerName'),
    city: parseOptionalString(input.city, 'city'),
    eventDatetime: new Date(parsedTimestamp),
    ticketPrice: input.ticketPrice,
    totalCapacity: input.totalCapacity,
  };
}

export class EventsService {
  async createEvent(input: CreateEventInput): Promise<EventRecord> {
    const validated = validateEventPayload(input);
    return eventsRepository.createEvent(validated);
  }

  async updateEvent(id: number, input: CreateEventInput): Promise<EventRecord> {
    const validated = validateEventPayload(input);
    const updated = await eventsRepository.updateEvent(id, validated);
    if (!updated) {
      throw new AppError('Event not found', 404);
    }
    return updated;
  }

  async deleteEvent(id: number): Promise<EventRecord> {
    const deleted = await eventsRepository.softDeleteEvent(id);
    if (!deleted) {
      throw new AppError('Event not found', 404);
    }
    return deleted;
  }

  async addSeats(id: number, input: AddSeatsInput): Promise<EventRecord> {
    if (typeof input.seats !== 'number' || !Number.isInteger(input.seats) || input.seats < 1) {
      throw new AppError('seats must be a positive integer of at least 1', 400);
    }

    const updated = await eventsRepository.addSeats(id, input.seats);
    if (!updated) {
      throw new AppError('Event not found', 404);
    }
    return updated;
  }

  async listUpcomingEvents(): Promise<EventRecord[]> {
    return eventsRepository.findUpcomingEvents();
  }

  async searchEvents(query: SearchEventsQuery): Promise<EventRecord[]> {
    const startDate = parseOptionalFilterDate(query.startDate, 'startDate');
    const endDate = parseOptionalFilterDate(query.endDate, 'endDate');
    if (startDate && endDate && startDate.getTime() > endDate.getTime()) {
      throw new AppError('startDate must not be after endDate', 400);
    }

    const minPrice = parseOptionalFilterPrice(query.minPrice, 'minPrice');
    const maxPrice = parseOptionalFilterPrice(query.maxPrice, 'maxPrice');
    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
      throw new AppError('minPrice must not exceed maxPrice', 400);
    }

    const filters: SearchEventsFilters = {
      name: parseOptionalFilterString(query.name, 'name'),
      venue: parseOptionalFilterString(query.venue, 'venue'),
      category: parseOptionalFilterString(query.category, 'category'),
      startDate,
      endDate,
      minPrice,
      maxPrice,
    };

    return eventsRepository.findUpcomingEvents(filters);
  }
}

export const eventsService = new EventsService();
