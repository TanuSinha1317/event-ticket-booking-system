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
    <div className="min-h-screen bg-dotted-canvas text-[#0F172A] flex flex-col">
      <header className="border-b border-slate-200/80 bg-white/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F172A] text-white shadow-xs">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="h-5 w-5 text-[#A78BFA]"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z"
                />
              </svg>
            </span>
            <h1 className="text-lg font-bold tracking-tight text-[#0F172A] sm:text-xl">
              Event Ticket Booking System
            </h1>
          </div>
          <span className="hidden rounded-full bg-[#F5F3FF] px-3 py-1 text-xs font-semibold text-[#7C3AED] sm:inline-block">
            Live Events &amp; Instant Ticketing
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-8 sm:px-6 lg:py-12">
        <div className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
          <section className="relative overflow-hidden rounded-2xl bg-[#0F172A] p-7 text-white shadow-lg sm:p-10 lg:col-span-7">
            <div
              className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#7C3AED]/25 blur-3xl"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-20 -left-16 h-56 w-56 rounded-full bg-[#7C3AED]/15 blur-3xl"
              aria-hidden="true"
            />

            <div className="relative">
              <span className="inline-flex items-center rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-xs font-medium text-violet-200">
                Concerts • Conferences • Sports • Theatre
              </span>
              <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                Book unforgettable live experiences with guaranteed seat accuracy.
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
                Discover curated upcoming events, filter by venue, category, date, and price, and
                manage your digital tickets effortlessly in one place.
              </p>

              <dl className="mt-8 grid grid-cols-1 gap-4 border-t border-slate-800 pt-6 sm:grid-cols-3">
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    Inventory
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-white">Real-time seat lock</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    Ticketing
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-white">Instant confirmation</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    Control
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-white">Flexible cancellation</dd>
                </div>
              </dl>
            </div>
          </section>

          <section className="w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-md sm:p-8 lg:col-span-5">
            <div>
              <h2 className="text-xl font-bold text-[#0F172A]">
                {mode === 'customer-register'
                  ? 'Create Customer Account'
                  : mode === 'admin-login'
                    ? 'Administrator Sign In'
                    : 'Customer Sign In'}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {mode === 'admin-login'
                  ? 'Authorized administrators only. Manage events and capacity.'
                  : mode === 'customer-register'
                    ? 'Join to discover events and reserve seats.'
                    : 'Welcome back. Sign in to view events and bookings.'}
              </p>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => switchMode('customer-login')}
                className={`rounded-lg px-2 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${
                  mode === 'customer-login'
                    ? 'bg-[#F5F3FF] text-[#7C3AED] shadow-xs ring-1 ring-violet-200'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                Customer Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('customer-register')}
                className={`rounded-lg px-2 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${
                  mode === 'customer-register'
                    ? 'bg-[#F5F3FF] text-[#7C3AED] shadow-xs ring-1 ring-violet-200'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                Customer Register
              </button>
              <button
                type="button"
                onClick={() => switchMode('admin-login')}
                className={`rounded-lg px-2 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${
                  mode === 'admin-login'
                    ? 'bg-[#0F172A] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                Admin Sign In
              </button>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700"
              >
                {errorMessage}
              </div>
            )}

            {successMessage && (
              <div
                role="status"
                className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-[#059669]"
              >
                {successMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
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
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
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
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className={`w-full rounded-lg px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${
                  mode === 'admin-login'
                    ? 'bg-[#0F172A] hover:bg-slate-800 focus-visible:ring-[#0F172A]'
                    : 'bg-[#7C3AED] hover:bg-violet-700 focus-visible:ring-[#7C3AED]'
                }`}
              >
                {isSubmitting
                  ? 'Processing...'
                  : mode === 'customer-register'
                    ? 'Create Account'
                    : 'Sign In'}
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
