export type EventStatus = 'ACTIVE' | 'CANCELLED';

export interface EventItem {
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

export interface EventSearchFilters {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
  minPrice?: string;
  maxPrice?: string;
}
