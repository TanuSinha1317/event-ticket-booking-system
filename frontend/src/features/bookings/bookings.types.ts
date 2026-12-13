export type BookingStatus = 'CONFIRMED' | 'CANCELLED';

export interface BookingItem {
  id: number;
  bookingId: string;
  userId: number;
  eventId: number;
  quantity: number;
  ticketPrice: number;
  totalAmount: number;
  status: BookingStatus;
  createdAt: string;
  cancelledAt: string | null;
}

export interface MyBookingItem extends BookingItem {
  eventName: string;
  publicEventId: string;
  eventDatetime: string;
  venue: string;
  eventStatus: string;
}
