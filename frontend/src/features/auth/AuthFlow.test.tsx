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

describe('Frontend Authentication & Role-Based Navigation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the common landing page with Customer and Admin entry options and hides protected screens when unauthenticated', () => {
    render(<App />);

    expect(
      screen.getByRole('heading', { name: /event ticket booking system/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /customer sign in/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /customer register/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /admin sign in/i })).toBeInTheDocument();

    expect(screen.queryByRole('button', { name: /logout/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /my bookings/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /manage events/i })).not.toBeInTheDocument();
  });

  it('registers a customer via POST /api/auth/register and displays success feedback', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      mockJsonResponse(201, {
        user: {
          id: 1,
          name: 'Test Customer',
          email: 'customer@example.com',
          role: 'CUSTOMER',
        },
      })
    );

    render(<App />);

    await user.click(screen.getByRole('button', { name: /customer register/i }));

    await user.type(screen.getByLabelText(/name/i), 'Test Customer');
    await user.type(screen.getByLabelText(/email/i), 'customer@example.com');
    await user.type(screen.getByLabelText(/password/i), 'password123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/auth/register',
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Test Customer',
            email: 'customer@example.com',
            password: 'password123',
          }),
        })
      );
    });

    expect(await screen.findByText(/registration successful/i)).toBeInTheDocument();
  });

  it('displays backend validation/conflict errors on registration failure', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      mockJsonResponse(409, {
        message: 'An account with this email already exists',
      })
    );

    render(<App />);

    await user.click(screen.getByRole('button', { name: /customer register/i }));
    await user.type(screen.getByLabelText(/name/i), 'Test Customer');
    await user.type(screen.getByLabelText(/email/i), 'customer@example.com');
    await user.type(screen.getByLabelText(/password/i), 'password123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(
      await screen.findByText('An account with this email already exists')
    ).toBeInTheDocument();
  });

  it('shows Admin login without any admin registration option', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /admin sign in/i }));

    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^sign in$/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/name/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /create account/i })).not.toBeInTheDocument();
  });

  it('displays backend authentication errors on login failure', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      mockJsonResponse(401, {
        message: 'Invalid email or password',
      })
    );

    render(<App />);

    await user.click(screen.getByRole('button', { name: /customer sign in/i }));
    await user.type(screen.getByLabelText(/email/i), 'customer@example.com');
    await user.type(screen.getByLabelText(/password/i), 'wrongpassword');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByText('Invalid email or password')).toBeInTheDocument();
  });

  it('logs in a CUSTOMER, shows customer navigation, and logs out cleanly', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          token: 'customer-jwt-token',
          user: {
            id: 2,
            name: 'Test Customer',
            email: 'customer@example.com',
            role: 'CUSTOMER',
          },
        })
      )
      .mockResolvedValue(mockJsonResponse(200, { events: [] }));

    render(<App />);

    await user.click(screen.getByRole('button', { name: /customer sign in/i }));
    await user.type(screen.getByLabelText(/email/i), 'customer@example.com');
    await user.type(screen.getByLabelText(/password/i), 'password123');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/auth/login',
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'customer@example.com',
            password: 'password123',
          }),
        })
      );
    });

    expect(await screen.findByRole('button', { name: /upcoming events/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /my bookings/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /logout/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /manage events/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /logout/i }));

    expect(screen.getByRole('button', { name: /customer sign in/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /logout/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /my bookings/i })).not.toBeInTheDocument();
  });

  it('logs in an ADMIN and shows admin-appropriate navigation', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          token: 'admin-jwt-token',
          user: {
            id: 1,
            name: 'System Admin',
            email: 'admin@example.com',
            role: 'ADMIN',
          },
        })
      )
      .mockResolvedValue(mockJsonResponse(200, { events: [] }));

    render(<App />);

    await user.click(screen.getByRole('button', { name: /admin sign in/i }));
    await user.type(screen.getByLabelText(/email/i), 'admin@example.com');
    await user.type(screen.getByLabelText(/password/i), 'AdminPassword123!');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByRole('button', { name: /manage events/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /upcoming events/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /logout/i })).toBeInTheDocument();
  });
});
