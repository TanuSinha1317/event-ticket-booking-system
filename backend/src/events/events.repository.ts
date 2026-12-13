import { pool } from '../db/pool.js';
import { AppError } from '../middleware/errorHandler.js';

export type EventStatus = 'ACTIVE' | 'CANCELLED';

export interface EventRecord {
  id: number;
  eventId: string;
  eventCode: string;
  name: string;
  category: string;
  venue: string;
  description: string | null;
  organizerName: string | null;
  city: string | null;
  eventDatetime: string;
  ticketPrice: number;
  totalCapacity: number;
  availableSeats: number;
  status: EventStatus;
}

export interface CreateEventRecordInput {
  eventCode: string;
  name: string;
  category: string;
  venue: string;
  description: string | null;
  organizerName: string | null;
  city: string | null;
  eventDatetime: Date;
  ticketPrice: number;
  totalCapacity: number;
}

export interface SearchEventsFilters {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: Date;
  endDate?: Date;
  minPrice?: number;
  maxPrice?: number;
}

interface EventRow {
  id: string;
  event_id: string;
  event_code: string;
  name: string;
  category: string;
  venue: string;
  description: string | null;
  organizer_name: string | null;
  city: string | null;
  event_datetime: Date;
  ticket_price: string;
  total_capacity: number;
  available_seats: number;
  status: EventStatus;
}

function mapEventRow(row: EventRow): EventRecord {
  return {
    id: Number(row.id),
    eventId: row.event_id,
    eventCode: row.event_code,
    name: row.name,
    category: row.category,
    venue: row.venue,
    description: row.description,
    organizerName: row.organizer_name,
    city: row.city,
    eventDatetime: row.event_datetime.toISOString(),
    ticketPrice: Number(row.ticket_price),
    totalCapacity: row.total_capacity,
    availableSeats: row.available_seats,
    status: row.status,
  };
}

export class EventsRepository {
  async createEvent(input: CreateEventRecordInput): Promise<EventRecord> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const utcYear = new Date().getUTCFullYear();
      const counterResult = await client.query<{ last_seq: number }>(
        `INSERT INTO public_id_counters (entity, year_num, last_seq)
         VALUES ('EVENT', $1, 1)
         ON CONFLICT (entity, year_num)
         DO UPDATE SET last_seq = public_id_counters.last_seq + 1
         RETURNING last_seq`,
        [utcYear]
      );

      const seq = String(counterResult.rows[0].last_seq).padStart(4, '0');
      const yearSuffix = String(utcYear).slice(-2);
      const eventId = `EVT${yearSuffix}${seq}`;

      const insertResult = await client.query<EventRow>(
        `INSERT INTO events (
           event_id, event_code, name, category, venue,
           description, organizer_name, city, event_datetime,
           ticket_price, total_capacity, available_seats, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $11, 'ACTIVE')
         RETURNING id, event_id, event_code, name, category, venue,
                   description, organizer_name, city, event_datetime,
                   ticket_price, total_capacity, available_seats, status`,
        [
          eventId,
          input.eventCode,
          input.name,
          input.category,
          input.venue,
          input.description,
          input.organizerName,
          input.city,
          input.eventDatetime,
          input.ticketPrice,
          input.totalCapacity,
        ]
      );

      await client.query('COMMIT');
      return mapEventRow(insertResult.rows[0]);
    } catch (error) {
      await client.query('ROLLBACK');
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === '23505'
      ) {
        throw new AppError('An event with this event code already exists', 409);
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async updateEvent(id: number, input: CreateEventRecordInput): Promise<EventRecord | null> {
    try {
      const result = await pool.query<EventRow>(
        `UPDATE events
         SET event_code = $1,
             name = $2,
             category = $3,
             venue = $4,
             description = $5,
             organizer_name = $6,
             city = $7,
             event_datetime = $8,
             ticket_price = $9,
             available_seats = available_seats + ($10 - total_capacity),
             total_capacity = $10,
             updated_at = NOW()
         WHERE id = $11
         RETURNING id, event_id, event_code, name, category, venue,
                   description, organizer_name, city, event_datetime,
                   ticket_price, total_capacity, available_seats, status`,
        [
          input.eventCode,
          input.name,
          input.category,
          input.venue,
          input.description,
          input.organizerName,
          input.city,
          input.eventDatetime,
          input.ticketPrice,
          input.totalCapacity,
          id,
        ]
      );

      return result.rows[0] ? mapEventRow(result.rows[0]) : null;
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === '23505'
      ) {
        throw new AppError('An event with this event code already exists', 409);
      }
      throw error;
    }
  }

  async softDeleteEvent(id: number): Promise<EventRecord | null> {
    const result = await pool.query<EventRow>(
      `UPDATE events
       SET status = 'CANCELLED',
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, event_id, event_code, name, category, venue,
                 description, organizer_name, city, event_datetime,
                 ticket_price, total_capacity, available_seats, status`,
      [id]
    );

    return result.rows[0] ? mapEventRow(result.rows[0]) : null;
  }

  async addSeats(id: number, seats: number): Promise<EventRecord | null> {
    const result = await pool.query<EventRow>(
      `UPDATE events
       SET total_capacity = total_capacity + $1,
           available_seats = available_seats + $1,
           updated_at = NOW()
       WHERE id = $2
       RETURNING id, event_id, event_code, name, category, venue,
                 description, organizer_name, city, event_datetime,
                 ticket_price, total_capacity, available_seats, status`,
      [seats, id]
    );

    return result.rows[0] ? mapEventRow(result.rows[0]) : null;
  }

  async findUpcomingEvents(filters: SearchEventsFilters = {}): Promise<EventRecord[]> {
    const conditions: string[] = [`status = 'ACTIVE'`, `event_datetime > NOW()`];
    const params: unknown[] = [];

    if (filters.name) {
      params.push(`%${filters.name}%`);
      conditions.push(`name ILIKE $${params.length}`);
    }

    if (filters.venue) {
      params.push(`%${filters.venue}%`);
      conditions.push(`venue ILIKE $${params.length}`);
    }

    if (filters.category) {
      params.push(filters.category);
      conditions.push(`LOWER(category) = LOWER($${params.length})`);
    }

    if (filters.startDate) {
      params.push(filters.startDate);
      conditions.push(`event_datetime >= $${params.length}`);
    }

    if (filters.endDate) {
      params.push(filters.endDate);
      conditions.push(`event_datetime <= $${params.length}`);
    }

    if (filters.minPrice !== undefined) {
      params.push(filters.minPrice);
      conditions.push(`ticket_price >= $${params.length}`);
    }

    if (filters.maxPrice !== undefined) {
      params.push(filters.maxPrice);
      conditions.push(`ticket_price <= $${params.length}`);
    }

    const result = await pool.query<EventRow>(
      `SELECT id, event_id, event_code, name, category, venue,
              description, organizer_name, city, event_datetime,
              ticket_price, total_capacity, available_seats, status
       FROM events
       WHERE ${conditions.join(' AND ')}
       ORDER BY event_datetime ASC, id ASC`,
      params
    );

    return result.rows.map(mapEventRow);
  }
}

export const eventsRepository = new EventsRepository();
