import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../../shared/api';
import { bookEventTickets } from '../bookings/bookings.api';
import type { BookingItem } from '../bookings/bookings.types';
import { fetchUpcomingEvents, searchEvents } from './events.api';
import type { EventItem, EventSearchFilters } from './events.types';

interface EventDiscoveryViewProps {
  token: string;
}

const emptyFilters: EventSearchFilters = {
  name: '',
  venue: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: '',
};

function getCategoryBadgeClasses(category: string): string {
  switch (category.trim().toLowerCase()) {
    case 'concert':
      return 'bg-[#F5F3FF] text-[#7C3AED] ring-1 ring-violet-200';
    case 'conference':
      return 'bg-sky-50 text-sky-700 ring-1 ring-sky-200';
    case 'sports':
      return 'bg-amber-50 text-amber-700 ring-1 ring-amber-200';
    case 'theatre':
      return 'bg-rose-50 text-rose-700 ring-1 ring-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 ring-1 ring-slate-200';
  }
}

export function EventDiscoveryView({ token }: EventDiscoveryViewProps) {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [filters, setFilters] = useState<EventSearchFilters>(emptyFilters);
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bookingInFlightId, setBookingInFlightId] = useState<number | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingItem | null>(null);
  const idempotencyKeysRef = useRef<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setErrorMessage(null);

    fetchUpcomingEvents(token)
      .then((data) => {
        if (active) {
          setEvents(data.events);
        }
      })
      .catch((error) => {
        if (active) {
          setErrorMessage(error instanceof ApiError ? error.message : 'Failed to load events');
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [token]);

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const data = await searchEvents(token, filters);
      setEvents(data.events);
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Failed to search events');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleReset() {
    setFilters(emptyFilters);
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const data = await fetchUpcomingEvents(token);
      setEvents(data.events);
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Failed to load events');
    } finally {
      setIsLoading(false);
    }
  }

  function getQuantityValue(eventId: number): number {
    const raw = quantities[eventId];
    if (raw === undefined || raw === '') {
      return 1;
    }
    return Number(raw);
  }

  async function handleBook(item: EventItem) {
    setErrorMessage(null);
    setConfirmedBooking(null);

    const tickets = getQuantityValue(item.id);
    if (!Number.isInteger(tickets) || tickets < 1 || tickets > item.availableSeats) {
      setErrorMessage(`Please enter a whole ticket quantity between 1 and ${item.availableSeats}.`);
      return;
    }

    const intentKey = `${item.id}:${tickets}`;
    if (!idempotencyKeysRef.current[intentKey]) {
      idempotencyKeysRef.current[intentKey] =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${item.id}-${tickets}-${Date.now()}`;
    }

    setBookingInFlightId(item.id);
    try {
      const { booking } = await bookEventTickets(
        token,
        item.id,
        tickets,
        idempotencyKeysRef.current[intentKey]
      );
      delete idempotencyKeysRef.current[intentKey];
      setConfirmedBooking(booking);
      setEvents((prev) =>
        prev.map((ev) =>
          ev.id === item.id
            ? { ...ev, availableSeats: Math.max(0, ev.availableSeats - booking.quantity) }
            : ev
        )
      );
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Booking failed');
    } finally {
      setBookingInFlightId(null);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">Upcoming Events</h2>
            <p className="mt-1 text-sm text-slate-600">
              Search and filter upcoming events, then select ticket quantity to book.
            </p>
          </div>
          <span className="rounded-full bg-[#F5F3FF] px-3 py-1 text-xs font-semibold text-[#7C3AED]">
            {events.length} {events.length === 1 ? 'Event' : 'Events'}
          </span>
        </div>

        <form
          onSubmit={handleSearch}
          className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <label htmlFor="filter-name" className="block text-xs font-semibold text-slate-700">
              Event Name
            </label>
            <input
              id="filter-name"
              type="text"
              value={filters.name ?? ''}
              onChange={(e) => setFilters((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="Search by name"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
            />
          </div>

          <div>
            <label htmlFor="filter-venue" className="block text-xs font-semibold text-slate-700">
              Venue
            </label>
            <input
              id="filter-venue"
              type="text"
              value={filters.venue ?? ''}
              onChange={(e) => setFilters((prev) => ({ ...prev, venue: e.target.value }))}
              placeholder="Filter by venue"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
            />
          </div>

          <div>
            <label htmlFor="filter-category" className="block text-xs font-semibold text-slate-700">
              Category
            </label>
            <input
              id="filter-category"
              type="text"
              value={filters.category ?? ''}
              onChange={(e) => setFilters((prev) => ({ ...prev, category: e.target.value }))}
              placeholder="e.g. concert"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
            />
          </div>

          <div>
            <label
              htmlFor="filter-start-date"
              className="block text-xs font-semibold text-slate-700"
            >
              Start Date
            </label>
            <input
              id="filter-start-date"
              type="date"
              value={filters.startDate ?? ''}
              onChange={(e) => setFilters((prev) => ({ ...prev, startDate: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
            />
          </div>

          <div>
            <label htmlFor="filter-end-date" className="block text-xs font-semibold text-slate-700">
              End Date
            </label>
            <input
              id="filter-end-date"
              type="date"
              value={filters.endDate ?? ''}
              onChange={(e) => setFilters((prev) => ({ ...prev, endDate: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
            />
          </div>

          <div>
            <label
              htmlFor="filter-min-price"
              className="block text-xs font-semibold text-slate-700"
            >
              Min Price
            </label>
            <input
              id="filter-min-price"
              type="number"
              min="0"
              step="0.01"
              value={filters.minPrice ?? ''}
              onChange={(e) => setFilters((prev) => ({ ...prev, minPrice: e.target.value }))}
              placeholder="0"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
            />
          </div>

          <div>
            <label
              htmlFor="filter-max-price"
              className="block text-xs font-semibold text-slate-700"
            >
              Max Price
            </label>
            <input
              id="filter-max-price"
              type="number"
              min="0"
              step="0.01"
              value={filters.maxPrice ?? ''}
              onChange={(e) => setFilters((prev) => ({ ...prev, maxPrice: e.target.value }))}
              placeholder="1000"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
            />
          </div>

          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="flex-1 rounded-lg bg-[#7C3AED] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-violet-700 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2"
            >
              Search
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
            >
              Reset
            </button>
          </div>
        </form>
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {confirmedBooking && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm text-[#059669] shadow-xs"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="h-5 w-5 shrink-0"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
          <span>
            Booking confirmed: <strong className="font-mono">{confirmedBooking.bookingId}</strong> —{' '}
            {confirmedBooking.quantity} ticket(s), total ${confirmedBooking.totalAmount.toFixed(2)}.
          </span>
        </div>
      )}

      {isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Loading events...
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          No upcoming events found.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {events.map((item) => {
            const isSoldOut = item.availableSeats <= 0;
            const hasStarted = Date.parse(item.eventDatetime) <= Date.now();
            const isProcessing = bookingInFlightId === item.id;
            const isDisabled = isSoldOut || hasStarted || isProcessing;

            return (
              <article
                key={item.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-6 shadow-xs transition duration-150 ${
                  isSoldOut || hasStarted
                    ? 'border-slate-200 bg-slate-50/70'
                    : 'border-slate-200 hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${getCategoryBadgeClasses(item.category)}`}
                      >
                        {item.category}
                      </span>
                      {isSoldOut && (
                        <span className="inline-block rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 ring-1 ring-red-200">
                          Sold Out
                        </span>
                      )}
                      {!isSoldOut && hasStarted && (
                        <span className="inline-block rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          Started
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-xs font-medium text-slate-500">
                      {item.eventId}
                    </span>
                  </div>

                  <h3 className="mt-3 text-lg font-bold text-[#0F172A]">{item.name}</h3>
                  {item.description && (
                    <p className="mt-1 text-sm text-slate-600 line-clamp-2">{item.description}</p>
                  )}

                  <dl className="mt-4 grid grid-cols-1 gap-2 rounded-xl bg-[#F8FAFC] p-3.5 text-sm text-slate-700 sm:grid-cols-2">
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Venue
                      </dt>
                      <dd className="mt-0.5 font-medium text-[#0F172A]">
                        {item.venue}
                        {item.city ? `, ${item.city}` : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Date
                      </dt>
                      <dd className="mt-0.5 font-medium text-[#0F172A]">
                        {new Date(item.eventDatetime).toLocaleString()}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Price
                      </dt>
                      <dd className="mt-0.5 text-base font-bold text-[#7C3AED]">
                        ${item.ticketPrice.toFixed(2)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Availability
                      </dt>
                      <dd
                        className={`mt-0.5 font-semibold ${
                          isSoldOut ? 'text-red-600' : 'text-[#059669]'
                        }`}
                      >
                        {item.availableSeats} seats available
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-5 flex items-center gap-3 border-t border-slate-100 pt-4">
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                    <span>Tickets</span>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, item.availableSeats)}
                      aria-label={`Tickets for ${item.name}`}
                      value={quantities[item.id] ?? '1'}
                      disabled={isDisabled}
                      onChange={(e) =>
                        setQuantities((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-[#0F172A] focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={isDisabled}
                    onClick={() => handleBook(item)}
                    className="ml-auto rounded-lg bg-[#7C3AED] px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-violet-700 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
                  >
                    Book
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
