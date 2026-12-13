import { useState } from 'react';
import { AuthPortal } from './features/auth/AuthPortal';
import type { AuthSession } from './features/auth/auth.types';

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
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Event Ticket Booking System</h1>
            <p className="text-xs text-slate-500">
              Signed in as {session.user.name} ({session.user.role})
            </p>
          </div>

          <nav className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveView('events')}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                activeView === 'events'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              Upcoming Events
            </button>

            {!isAdmin && (
              <button
                type="button"
                onClick={() => setActiveView('bookings')}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  activeView === 'bookings'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                My Bookings
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveView('admin-events')}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  activeView === 'admin-events'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                Manage Events
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
            >
              Logout
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl p-4 sm:p-6">
        {activeView === 'events' && (
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-xl font-semibold text-slate-900">Upcoming Events</h2>
            <p className="mt-2 text-sm text-slate-600">Event discovery and ticket booking view.</p>
          </section>
        )}

        {activeView === 'bookings' && !isAdmin && (
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-xl font-semibold text-slate-900">My Bookings</h2>
            <p className="mt-2 text-sm text-slate-600">Your booking history and cancellations.</p>
          </section>
        )}

        {activeView === 'admin-events' && isAdmin && (
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-xl font-semibold text-slate-900">Manage Events</h2>
            <p className="mt-2 text-sm text-slate-600">
              Admin event creation, editing, seat management, and deletion.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
