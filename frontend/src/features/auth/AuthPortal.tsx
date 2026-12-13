import { useState, type FormEvent } from 'react';
import { ApiError } from '../../shared/api';
import { loginUser, registerCustomer } from './auth.api';
import type { AuthEntryMode, AuthSession } from './auth.types';

interface AuthPortalProps {
  onLoginSuccess: (session: AuthSession) => void;
}

export function AuthPortal({ onLoginSuccess }: AuthPortalProps) {
  const [mode, setMode] = useState<AuthEntryMode>('customer-login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function switchMode(nextMode: AuthEntryMode) {
    setMode(nextMode);
    setErrorMessage(null);
    setSuccessMessage(null);
    setPassword('');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    try {
      if (mode === 'customer-register') {
        await registerCustomer({ name, email, password });
        setSuccessMessage('Registration successful. Please sign in to continue.');
        setName('');
        setPassword('');
        setMode('customer-login');
      } else {
        const session = await loginUser({ email, password });
        onLoginSuccess(session);
      }
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Unable to complete request. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
      <section className="w-full max-w-md rounded-xl bg-white p-6 sm:p-8 shadow-sm border border-slate-200">
        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Event Ticket Booking System
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Discover upcoming events, manage bookings, and administer capacity.
          </p>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-2 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => switchMode('customer-login')}
            className={`rounded-md px-2 py-2 text-xs font-medium transition ${
              mode === 'customer-login'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Customer Sign In
          </button>
          <button
            type="button"
            onClick={() => switchMode('customer-register')}
            className={`rounded-md px-2 py-2 text-xs font-medium transition ${
              mode === 'customer-register'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Customer Register
          </button>
          <button
            type="button"
            onClick={() => switchMode('admin-login')}
            className={`rounded-md px-2 py-2 text-xs font-medium transition ${
              mode === 'admin-login'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Admin Sign In
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {errorMessage}
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
          >
            {successMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === 'customer-register' && (
            <div>
              <label htmlFor="auth-name" className="block text-sm font-medium text-slate-700">
                Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jane Doe"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-md bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition"
          >
            {mode === 'customer-register' ? 'Create Account' : 'Sign In'}
          </button>
        </form>
      </section>
    </main>
  );
}
