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

const sampleAdminEvent = {
  id: 1,
  eventId: 'EVT260001',
  eventCode: 'CONF-2026-01',
  name: 'Tech Summit 2026',
  category: 'conference',
  venue: 'Convention Center',
  description: 'Annual tech conference',
  organizerName: 'Incubyte',
  city: 'Pune',
  eventDatetime: '2027-12-25T18:00:00.000Z',
  ticketPrice: 499,
  totalCapacity: 100,
  availableSeats: 100,
  status: 'ACTIVE',
};

async function signInAsAdmin(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /admin sign in/i }));
  await user.type(screen.getByLabelText(/email/i), 'admin@example.com');
  await user.type(screen.getByLabelText(/password/i), 'AdminPassword123!');
  await user.click(screen.getByRole('button', { name: /^sign in$/i }));
}

describe('Admin Event Management Screen', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prevents CUSTOMER users from accessing admin event management controls', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          token: 'customer-jwt',
          user: { id: 2, name: 'Test Customer', email: 'customer@example.com', role: 'CUSTOMER' },
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(200, { events: [sampleAdminEvent] }));

    render(<App />);
    await user.click(screen.getByRole('button', { name: /customer sign in/i }));
    await user.type(screen.getByLabelText(/email/i), 'customer@example.com');
    await user.type(screen.getByLabelText(/password/i), 'password123');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByText('Tech Summit 2026')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /manage events/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /create event/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add seats/i })).not.toBeInTheDocument();
  });

  it('allows ADMIN to view manageable events and create a new event via POST /api/events', async () => {
    const user = userEvent.setup();
    const createdEvent = {
      ...sampleAdminEvent,
      id: 2,
      eventId: 'EVT260002',
      eventCode: 'MUSIC-2027',
      name: 'Symphony Night',
      category: 'concert',
      venue: 'Opera House',
      ticketPrice: 250,
      totalCapacity: 200,
      availableSeats: 200,
    };

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          token: 'admin-jwt',
          user: { id: 1, name: 'System Admin', email: 'admin@example.com', role: 'ADMIN' },
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(200, { events: [sampleAdminEvent] }))
      .mockResolvedValueOnce(mockJsonResponse(201, { event: createdEvent }))
      .mockResolvedValueOnce(mockJsonResponse(200, { events: [sampleAdminEvent, createdEvent] }));

    render(<App />);
    await signInAsAdmin(user);

    expect(await screen.findByText('Tech Summit 2026')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/event code/i), 'MUSIC-2027');
    await user.type(screen.getByLabelText(/event name/i), 'Symphony Night');
    await user.type(screen.getByLabelText(/category/i), 'concert');
    await user.type(screen.getByLabelText(/venue/i), 'Opera House');
    await user.type(screen.getByLabelText(/^city$/i), 'Mumbai');
    await user.type(screen.getByLabelText(/organizer/i), 'Symphony Org');
    await user.type(screen.getByLabelText(/description/i), 'Evening concert');
    await user.type(screen.getByLabelText(/date & time/i), '2027-11-15T19:30');
    await user.type(screen.getByLabelText(/ticket price/i), '250');
    await user.type(screen.getByLabelText(/total capacity/i), '200');
    await user.click(screen.getByRole('button', { name: /create event/i }));

    await waitFor(() => {
      const postCall = fetchSpy.mock.calls.find(
        ([url, init]) => url === '/api/events' && init?.method === 'POST'
      );
      expect(postCall).toBeDefined();
      expect(postCall?.[1]).toEqual(
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer admin-jwt',
          }),
        })
      );
    });

    expect(await screen.findByText(/event created/i)).toBeInTheDocument();
    expect(await screen.findByText('Symphony Night')).toBeInTheDocument();
  });

  it('displays backend validation or conflict errors when event creation fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          token: 'admin-jwt',
          user: { id: 1, name: 'System Admin', email: 'admin@example.com', role: 'ADMIN' },
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(200, { events: [sampleAdminEvent] }))
      .mockResolvedValueOnce(
        mockJsonResponse(409, { message: 'An event with this event code already exists' })
      );

    render(<App />);
    await signInAsAdmin(user);
    expect(await screen.findByText('Tech Summit 2026')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/event code/i), 'CONF-2026-01');
    await user.type(screen.getByLabelText(/event name/i), 'Duplicate Event');
    await user.type(screen.getByLabelText(/category/i), 'conference');
    await user.type(screen.getByLabelText(/venue/i), 'Hall A');
    await user.type(screen.getByLabelText(/date & time/i), '2027-11-15T19:30');
    await user.type(screen.getByLabelText(/ticket price/i), '100');
    await user.type(screen.getByLabelText(/total capacity/i), '50');
    await user.click(screen.getByRole('button', { name: /create event/i }));

    expect(
      await screen.findByText('An event with this event code already exists')
    ).toBeInTheDocument();
  });

  it('allows ADMIN to edit an event via PUT /api/events/:id and refreshes the event list', async () => {
    const user = userEvent.setup();
    const updatedEvent = {
      ...sampleAdminEvent,
      name: 'Tech Summit 2026 Updated',
      ticketPrice: 599,
    };

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          token: 'admin-jwt',
          user: { id: 1, name: 'System Admin', email: 'admin@example.com', role: 'ADMIN' },
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(200, { events: [sampleAdminEvent] }))
      .mockResolvedValueOnce(mockJsonResponse(200, { event: updatedEvent }))
      .mockResolvedValueOnce(mockJsonResponse(200, { events: [updatedEvent] }));

    render(<App />);
    await signInAsAdmin(user);
    expect(await screen.findByText('Tech Summit 2026')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /edit/i }));

    const nameInput = screen.getByLabelText(/event name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Tech Summit 2026 Updated');

    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      const putCall = fetchSpy.mock.calls.find(
        ([url, init]) => url === '/api/events/1' && init?.method === 'PUT'
      );
      expect(putCall).toBeDefined();
    });

    expect(await screen.findByText(/event updated/i)).toBeInTheDocument();
    expect(await screen.findByText('Tech Summit 2026 Updated')).toBeInTheDocument();
  });

  it('allows ADMIN to add seats via POST /api/events/:id/add-seats with { seats: 50 }', async () => {
    const user = userEvent.setup();
    const expandedEvent = {
      ...sampleAdminEvent,
      totalCapacity: 150,
      availableSeats: 150,
    };

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          token: 'admin-jwt',
          user: { id: 1, name: 'System Admin', email: 'admin@example.com', role: 'ADMIN' },
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(200, { events: [sampleAdminEvent] }))
      .mockResolvedValueOnce(mockJsonResponse(200, { event: expandedEvent }))
      .mockResolvedValueOnce(mockJsonResponse(200, { events: [expandedEvent] }));

    render(<App />);
    await signInAsAdmin(user);
    expect(await screen.findByText('Tech Summit 2026')).toBeInTheDocument();

    const addSeatsInput = screen.getByLabelText(/add seats for tech summit 2026/i);
    await user.clear(addSeatsInput);
    await user.type(addSeatsInput, '50');
    await user.click(screen.getByRole('button', { name: /add seats/i }));

    await waitFor(() => {
      const addSeatsCall = fetchSpy.mock.calls.find(
        ([url, init]) => url === '/api/events/1/add-seats' && init?.method === 'POST'
      );
      expect(addSeatsCall).toBeDefined();
      expect(addSeatsCall?.[1]).toEqual(
        expect.objectContaining({
          body: JSON.stringify({ seats: 50 }),
        })
      );
    });

    expect(await screen.findByText(/seats added/i)).toBeInTheDocument();
    expect(await screen.findByText(/150 \/ 150 seats available/i)).toBeInTheDocument();
  });

  it('allows ADMIN to soft-delete an event via DELETE /api/events/:id and refreshes the list', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          token: 'admin-jwt',
          user: { id: 1, name: 'System Admin', email: 'admin@example.com', role: 'ADMIN' },
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(200, { events: [sampleAdminEvent] }))
      .mockResolvedValueOnce(
        mockJsonResponse(200, { event: { ...sampleAdminEvent, status: 'CANCELLED' } })
      )
      .mockResolvedValueOnce(mockJsonResponse(200, { events: [] }));

    render(<App />);
    await signInAsAdmin(user);
    expect(await screen.findByText('Tech Summit 2026')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /delete/i }));

    await waitFor(() => {
      const deleteCall = fetchSpy.mock.calls.find(
        ([url, init]) => url === '/api/events/1' && init?.method === 'DELETE'
      );
      expect(deleteCall).toBeDefined();
    });

    expect(await screen.findByText(/event deleted/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText('Tech Summit 2026')).not.toBeInTheDocument();
    });
  });
});
