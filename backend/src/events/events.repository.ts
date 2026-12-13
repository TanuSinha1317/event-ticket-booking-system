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
}

export const eventsRepository = new EventsRepository();
