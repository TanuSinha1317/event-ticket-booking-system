import { apiRequest } from '../../shared/api';
import type { BookingItem, MyBookingItem } from './bookings.types';

export function bookEventTickets(
  token: string,
  eventId: number,
  tickets: number,
  idempotencyKey: string
): Promise<{ booking: BookingItem }> {
  return apiRequest<{ booking: BookingItem }>(`/api/events/${eventId}/book`, {
    method: 'POST',
    token,
    headers: { 'Idempotency-Key': idempotencyKey },
    body: { tickets },
  });
}

export function fetchMyBookings(token: string): Promise<{ bookings: MyBookingItem[] }> {
  return apiRequest<{ bookings: MyBookingItem[] }>('/api/bookings/me', { token });
}

export function cancelBooking(token: string, bookingId: number): Promise<{ booking: BookingItem }> {
  return apiRequest<{ booking: BookingItem }>(`/api/bookings/${bookingId}/cancel`, {
    method: 'POST',
    token,
  });
}
