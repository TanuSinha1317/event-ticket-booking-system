import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../../App';

function mockJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const sampleBookings = [
  {
    id: 10,
    bookingId: 'BKG-2026-000010',
    userId: 2,
    eventId: 1,
    eventName: 'Rock Night Live',
    publicEventId: 'EVT260001',
    eventDatetime: '2027-12-20T19:00:00.000Z',
    venue: 'Phoenix Arena',
    eventStatus: 'ACTIVE',
    quantity: 2,
    ticketPrice: 150,
    totalAmount: 300,
    status: 'CONFIRMED',
    createdAt: '2026-12-13T15:00:00.000Z',
    cancelledAt: null,
  },
  {
    id: 11,
    bookingId: 'BKG-2026-000011',
    userId: 2,
    eventId: 2,
    eventName: 'Cancelled Show',
    publicEventId: 'EVT260002',
    eventDatetime: '2027-12-22T19:00:00.000Z',
    venue: 'City Hall',
    eventStatus: 'ACTIVE',
    quantity: 1,
    ticketPrice: 200,
    totalAmount: 200,
    status: 'CANCELLED',
    createdAt: '2026-12-13T14:00:00.000Z',
    cancelledAt: '2026-12-13T14:30:00.000Z',
  },
  {
    id: 12,
    bookingId: 'BKG-2026-000012',
    userId: 2,
    eventId: 3,
    eventName: 'Past Meetup',
    publicEventId: 'EVT260003',
    eventDatetime: '2025-01-01T10:00:00.000Z',
    venue: 'Old Center',
    eventStatus: 'ACTIVE',
    quantity: 3,
    ticketPrice: 50,
    totalAmount: 150,
    status: 'CONFIRMED',
    createdAt: '2024-12-20T10:00:00.000Z',
    cancelledAt: null,
  },
];

async function signInAsCustomer(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /customer sign in/i }));
  await user.type(screen.getByLabelText(/email/i), 'customer@example.com');
  await user.type(screen.getByLabelText(/password/i), 'password123');
  await user.click(screen.getByRole('button', { name: /^sign in$/i }));
}

describe('Customer My Bookings & Cancellation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('retrieves customer bookings via GET /api/bookings/me, displays original prices/status, and disables cancel for cancelled or started events', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          token: 'customer-jwt',
          user: { id: 2, name: 'Test Customer', email: 'customer@example.com', role: 'CUSTOMER' },
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(200, { events: [] }))
      .mockResolvedValueOnce(mockJsonResponse(200, { bookings: sampleBookings }));

    render(<App />);
    await signInAsCustomer(user);

    await user.click(await screen.findByRole('button', { name: /my bookings/i }));

    expect(await screen.findByText('BKG-2026-000010')).toBeInTheDocument();
    expect(screen.getByText('Rock Night Live')).toBeInTheDocument();
    expect(screen.getByText(/300/)).toBeInTheDocument();
    expect(screen.getByText('BKG-2026-000011')).toBeInTheDocument();
    expect(screen.getByText('BKG-2026-000012')).toBeInTheDocument();

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/bookings/me',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer customer-jwt',
        }),
      })
    );

    const cancelButtons = screen.getAllByRole('button', { name: /cancel booking/i });
    expect(cancelButtons[0]).toBeEnabled();
    expect(cancelButtons[1]).toBeDisabled();
    expect(cancelButtons[2]).toBeDisabled();
  });

  it('cancels an eligible booking via POST /api/bookings/:id/cancel and updates its displayed status', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          token: 'customer-jwt',
          user: { id: 2, name: 'Test Customer', email: 'customer@example.com', role: 'CUSTOMER' },
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(200, { events: [] }))
      .mockResolvedValueOnce(mockJsonResponse(200, { bookings: [sampleBookings[0]] }))
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          booking: {
            ...sampleBookings[0],
            status: 'CANCELLED',
            cancelledAt: '2026-12-13T15:10:00.000Z',
          },
        })
      );

    render(<App />);
    await signInAsCustomer(user);
    await user.click(await screen.findByRole('button', { name: /my bookings/i }));

    expect(await screen.findByText('BKG-2026-000010')).toBeInTheDocument();

    const cancelButton = screen.getByRole('button', { name: /cancel booking/i });
    await user.click(cancelButton);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/bookings/10/cancel',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer customer-jwt',
          }),
        })
      );
    });

    expect(await screen.findByText('CANCELLED')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /cancel booking/i })).toBeDisabled();
  });
});
