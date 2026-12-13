import { apiRequest } from '../../shared/api';
import type { EventItem, EventSearchFilters } from './events.types';

export interface SaveEventPayload {
  eventCode: string;
  name: string;
  category: string;
  venue: string;
  description?: string;
  organizerName?: string;
  city?: string;
  eventDatetime: string;
  ticketPrice: number;
  totalCapacity: number;
}

export function fetchUpcomingEvents(token: string): Promise<{ events: EventItem[] }> {
  return apiRequest<{ events: EventItem[] }>('/api/events', { token });
}

export function searchEvents(
  token: string,
  filters: EventSearchFilters
): Promise<{ events: EventItem[] }> {
  const params = new URLSearchParams();

  if (filters.name?.trim()) params.set('name', filters.name.trim());
  if (filters.venue?.trim()) params.set('venue', filters.venue.trim());
  if (filters.category?.trim()) params.set('category', filters.category.trim());
  if (filters.startDate?.trim())
    params.set('startDate', `${filters.startDate.trim()}T00:00:00.000Z`);
  if (filters.endDate?.trim()) params.set('endDate', `${filters.endDate.trim()}T23:59:59.999Z`);
  if (filters.minPrice?.trim()) params.set('minPrice', filters.minPrice.trim());
  if (filters.maxPrice?.trim()) params.set('maxPrice', filters.maxPrice.trim());

  const query = params.toString();
  const path = query ? `/api/events/search?${query}` : '/api/events/search';
  return apiRequest<{ events: EventItem[] }>(path, { token });
}

export function createEvent(
  token: string,
  payload: SaveEventPayload
): Promise<{ event: EventItem }> {
  return apiRequest<{ event: EventItem }>('/api/events', {
    method: 'POST',
    token,
    body: payload,
  });
}

export function updateEvent(
  token: string,
  id: number,
  payload: SaveEventPayload
): Promise<{ event: EventItem }> {
  return apiRequest<{ event: EventItem }>(`/api/events/${id}`, {
    method: 'PUT',
    token,
    body: payload,
  });
}

export function deleteEvent(token: string, id: number): Promise<{ event: EventItem }> {
  return apiRequest<{ event: EventItem }>(`/api/events/${id}`, {
    method: 'DELETE',
    token,
  });
}

export function addEventSeats(
  token: string,
  id: number,
  seats: number
): Promise<{ event: EventItem }> {
  return apiRequest<{ event: EventItem }>(`/api/events/${id}/add-seats`, {
    method: 'POST',
    token,
    body: { seats },
  });
}
