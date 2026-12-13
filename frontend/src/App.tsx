import { useState } from 'react';
import { AuthPortal } from './features/auth/AuthPortal';
import type { AuthSession } from './features/auth/auth.types';
import { MyBookingsView } from './features/bookings/MyBookingsView';
import { AdminEventsView } from './features/events/AdminEventsView';
import { EventDiscoveryView } from './features/events/EventDiscoveryView';

type ActiveView = 'events' | 'bookings' | 'admin-events';

function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [activeView, setActiveView] = useState<ActiveView>('events');

  function handleLoginSuccess(nextSession: AuthSession) {
    setSession(nextSession);
    setActiveView(nextSession.user.role === 'ADMIN' ? 'admin-events' : 'events');
  }

  function handleLogout() {
    setSession(null);
    setActiveView('events');
  }

  if (!session) {
    return <AuthPortal onLoginSuccess={handleLoginSuccess} />;
  }

  const isAdmin = session.user.role === 'ADMIN';

  return (
    <div className="min-h-screen bg-dotted-canvas text-[#0F172A]">
      <header className="sticky top-0 z-10 border-b border-slate-800 bg-[#0F172A] text-white shadow-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#7C3AED] text-white shadow-xs">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z"
                />
              </svg>
            </span>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
                Event Ticket Booking System
              </h1>
              <p className="text-xs text-slate-300">
                Signed in as <span className="font-medium text-white">{session.user.name}</span>{' '}
                <span className="ml-1 inline-block rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-300">
                  {session.user.role}
                </span>
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveView('events')}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${
                activeView === 'events'
                  ? 'bg-[#7C3AED] text-white shadow-xs'
                  : 'text-slate-200 hover:bg-slate-800 hover:text-white'
              }`}
            >
              Upcoming Events
            </button>

            {!isAdmin && (
              <button
                type="button"
                onClick={() => setActiveView('bookings')}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${
                  activeView === 'bookings'
                    ? 'bg-[#7C3AED] text-white shadow-xs'
                    : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                }`}
              >
                My Bookings
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveView('admin-events')}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${
                  activeView === 'admin-events'
                    ? 'bg-[#7C3AED] text-white shadow-xs'
                    : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                }`}
              >
                Manage Events
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-slate-700 bg-slate-800/60 px-3.5 py-2 text-sm font-medium text-slate-200 hover:bg-slate-700 hover:text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
            >
              Logout
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl p-4 sm:p-6">
        {activeView === 'events' && <EventDiscoveryView token={session.token} />}

        {activeView === 'bookings' && !isAdmin && <MyBookingsView token={session.token} />}

        {activeView === 'admin-events' && isAdmin && <AdminEventsView token={session.token} />}
      </main>
    </div>
  );
}

export default App;
