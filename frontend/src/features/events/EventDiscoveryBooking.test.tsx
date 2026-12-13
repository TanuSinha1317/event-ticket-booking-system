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

const sampleEvents = [
  {
    id: 1,
    eventId: 'EVT260001',
    eventCode: 'ROCK-01',
    name: 'Rock Night Live',
    category: 'concert',
    venue: 'Phoenix Arena',
    description: 'Live rock concert',
    organizerName: 'Live Org',
    city: 'Mumbai',
    eventDatetime: '2027-12-20T19:00:00.000Z',
    ticketPrice: 150,
    totalCapacity: 100,
    availableSeats: 10,
    status: 'ACTIVE',
  },
  {
    id: 2,
    eventId: 'EVT260002',
    eventCode: 'SOLDOUT-01',
    name: 'Sold Out Finals',
    category: 'sports',
    venue: 'National Stadium',
    description: null,
    organizerName: null,
    city: 'Delhi',
    eventDatetime: '2027-12-25T16:00:00.000Z',
    ticketPrice: 300,
    totalCapacity: 50,
    availableSeats: 0,
    status: 'ACTIVE',
  },
  {
    id: 3,
    eventId: 'EVT260003',
    eventCode: 'STARTED-01',
    name: 'Already Started Event',
    category: 'conference',
    venue: 'Tech Hub',
    description: null,
    organizerName: null,
    city: 'Pune',
    eventDatetime: '2025-01-01T10:00:00.000Z',
    ticketPrice: 100,
    totalCapacity: 50,
    availableSeats: 25,
    status: 'ACTIVE',
  },
];

async function signInAsCustomer(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /customer sign in/i }));
  await user.type(screen.getByLabelText(/email/i), 'customer@example.com');
  await user.type(screen.getByLabelText(/password/i), 'password123');
  await user.click(screen.getByRole('button', { name: /^sign in$/i }));
}

describe('Customer Event Discovery & Ticket Booking', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('displays loading state, fetches GET /api/events, and renders event details, price, and available seats', async () => {
    const user = userEvent.setup();
    let resolveEvents!: (res: Response) => void;
    const pendingEventsPromise = new Promise<Response>((resolve) => {
      resolveEvents = resolve;
    });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          token: 'customer-jwt',
          user: { id: 2, name: 'Test Customer', email: 'customer@example.com', role: 'CUSTOMER' },
        })
      )
      .mockReturnValueOnce(pendingEventsPromise);

    render(<App />);
    await signInAsCustomer(user);

    expect(await screen.findByText(/loading events/i)).toBeInTheDocument();

    resolveEvents(mockJsonResponse(200, { events: sampleEvents }));

    expect(await screen.findByText('Rock Night Live')).toBeInTheDocument();
    expect(screen.getByText(/EVT260001/)).toBeInTheDocument();
    expect(screen.getByText(/Phoenix Arena/)).toBeInTheDocument();
    expect(screen.getByText(/\$150\.00|150/)).toBeInTheDocument();
    expect(screen.getByText(/10 seats available/i)).toBeInTheDocument();

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/events',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer customer-jwt',
        }),
      })
    );
  });

  it('displays empty and error states for event discovery', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          token: 'customer-jwt',
          user: { id: 2, name: 'Test Customer', email: 'customer@example.com', role: 'CUSTOMER' },
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(200, { events: [] }))
      .mockResolvedValueOnce(mockJsonResponse(500, { message: 'Failed to load events' }));

    render(<App />);
    await signInAsCustomer(user);

    expect(await screen.findByText(/no upcoming events found/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /search/i }));
    expect(await screen.findByText('Failed to load events')).toBeInTheDocument();
  });

  it('searches and filters events using GET /api/events/search with name, venue, category, date range, and price range', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          token: 'customer-jwt',
          user: { id: 2, name: 'Test Customer', email: 'customer@example.com', role: 'CUSTOMER' },
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(200, { events: sampleEvents }))
      .mockResolvedValueOnce(mockJsonResponse(200, { events: [sampleEvents[0]] }));

    render(<App />);
    await signInAsCustomer(user);
    expect(await screen.findByText('Rock Night Live')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/event name/i), 'Rock');
    await user.type(screen.getByLabelText(/venue/i), 'Phoenix');
    await user.type(screen.getByLabelText(/category/i), 'concert');
    await user.type(screen.getByLabelText(/start date/i), '2027-12-01');
    await user.type(screen.getByLabelText(/end date/i), '2027-12-31');
    await user.type(screen.getByLabelText(/min price/i), '100');
    await user.type(screen.getByLabelText(/max price/i), '200');
    await user.click(screen.getByRole('button', { name: /search/i }));

    await waitFor(() => {
      const searchCall = fetchSpy.mock.calls.find(([url]) =>
        String(url).startsWith('/api/events/search?')
      );
      expect(searchCall).toBeDefined();
      const url = String(searchCall?.[0]);
      expect(url).toContain('name=Rock');
      expect(url).toContain('venue=Phoenix');
      expect(url).toContain('category=concert');
      expect(url).toContain('startDate=');
      expect(url).toContain('endDate=');
      expect(url).toContain('minPrice=100');
      expect(url).toContain('maxPrice=200');
    });

    expect(screen.queryByText('Sold Out Finals')).not.toBeInTheDocument();
  });

  it('disables booking for sold-out or started events', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          token: 'customer-jwt',
          user: { id: 2, name: 'Test Customer', email: 'customer@example.com', role: 'CUSTOMER' },
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(200, { events: sampleEvents }));

    render(<App />);
    await signInAsCustomer(user);
    expect(await screen.findByText('Sold Out Finals')).toBeInTheDocument();

    const bookButtons = screen.getAllByRole('button', { name: /^book$/i });
    expect(bookButtons[0]).toBeEnabled();
    expect(bookButtons[1]).toBeDisabled();
    expect(bookButtons[2]).toBeDisabled();
  });

  it('submits booking with tickets and Idempotency-Key, disables button while processing, shows confirmation, and updates seat availability', async () => {
    const user = userEvent.setup();
    let resolveBooking!: (res: Response) => void;
    const pendingBookingPromise = new Promise<Response>((resolve) => {
      resolveBooking = resolve;
    });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          token: 'customer-jwt',
          user: { id: 2, name: 'Test Customer', email: 'customer@example.com', role: 'CUSTOMER' },
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(200, { events: [sampleEvents[0]] }))
      .mockReturnValueOnce(pendingBookingPromise);

    render(<App />);
    await signInAsCustomer(user);
    expect(await screen.findByText('Rock Night Live')).toBeInTheDocument();

    const qtyInput = screen.getByLabelText(/tickets for rock night live/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, '2');

    const bookButton = screen.getByRole('button', { name: /^book$/i });
    await user.click(bookButton);

    expect(bookButton).toBeDisabled();

    resolveBooking(
      mockJsonResponse(201, {
        booking: {
          id: 1,
          bookingId: 'BKG-2026-000001',
          userId: 2,
          eventId: 1,
          quantity: 2,
          ticketPrice: 150,
          totalAmount: 300,
          status: 'CONFIRMED',
          createdAt: '2026-12-13T15:00:00.000Z',
          cancelledAt: null,
        },
      })
    );

    expect(await screen.findByText(/BKG-2026-000001/)).toBeInTheDocument();
    expect(screen.getByText(/8 seats available/i)).toBeInTheDocument();

    const bookCall = fetchSpy.mock.calls.find(([url]) => url === '/api/events/1/book');
    expect(bookCall).toBeDefined();
    expect(bookCall?.[1]).toEqual(
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ tickets: 2 }),
        headers: expect.objectContaining({
          Authorization: 'Bearer customer-jwt',
          'Idempotency-Key': expect.any(String),
        }),
      })
    );
  });

  it('displays backend booking error messages when booking fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          token: 'customer-jwt',
          user: { id: 2, name: 'Test Customer', email: 'customer@example.com', role: 'CUSTOMER' },
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(200, { events: [sampleEvents[0]] }))
      .mockResolvedValueOnce(mockJsonResponse(409, { message: 'Insufficient seats available' }));

    render(<App />);
    await signInAsCustomer(user);
    expect(await screen.findByText('Rock Night Live')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^book$/i }));

    expect(await screen.findByText('Insufficient seats available')).toBeInTheDocument();
  });
});
