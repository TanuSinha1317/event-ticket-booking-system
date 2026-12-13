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
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-xl font-semibold text-slate-900">Upcoming Events</h2>
        <p className="mt-1 text-sm text-slate-600">
          Search and filter upcoming events, then select ticket quantity to book.
        </p>

        <form
          onSubmit={handleSearch}
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <label htmlFor="filter-name" className="block text-xs font-medium text-slate-700">
              Event Name
            </label>
            <input
              id="filter-name"
              type="text"
              value={filters.name ?? ''}
              onChange={(e) => setFilters((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="Search by name"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="filter-venue" className="block text-xs font-medium text-slate-700">
              Venue
            </label>
            <input
              id="filter-venue"
              type="text"
              value={filters.venue ?? ''}
              onChange={(e) => setFilters((prev) => ({ ...prev, venue: e.target.value }))}
              placeholder="Filter by venue"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="filter-category" className="block text-xs font-medium text-slate-700">
              Category
            </label>
            <input
              id="filter-category"
              type="text"
              value={filters.category ?? ''}
              onChange={(e) => setFilters((prev) => ({ ...prev, category: e.target.value }))}
              placeholder="e.g. concert"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="filter-start-date" className="block text-xs font-medium text-slate-700">
              Start Date
            </label>
            <input
              id="filter-start-date"
              type="date"
              value={filters.startDate ?? ''}
              onChange={(e) => setFilters((prev) => ({ ...prev, startDate: e.target.value }))}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="filter-end-date" className="block text-xs font-medium text-slate-700">
              End Date
            </label>
            <input
              id="filter-end-date"
              type="date"
              value={filters.endDate ?? ''}
              onChange={(e) => setFilters((prev) => ({ ...prev, endDate: e.target.value }))}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="filter-min-price" className="block text-xs font-medium text-slate-700">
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
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="filter-max-price" className="block text-xs font-medium text-slate-700">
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
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="rounded-md bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 transition"
            >
              Search
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
            >
              Reset
            </button>
          </div>
        </form>
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {confirmedBooking && (
        <div
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          Booking confirmed: <strong>{confirmedBooking.bookingId}</strong> —{' '}
          {confirmedBooking.quantity} ticket(s), total ${confirmedBooking.totalAmount.toFixed(2)}.
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-slate-600">Loading events...</p>
      ) : events.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
          No upcoming events found.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {events.map((item) => {
            const isSoldOut = item.availableSeats <= 0;
            const hasStarted = Date.parse(item.eventDatetime) <= Date.now();
            const isProcessing = bookingInFlightId === item.id;
            const isDisabled = isSoldOut || hasStarted || isProcessing;

            return (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                        {item.category}
                      </span>
                      <h3 className="mt-2 text-lg font-semibold text-slate-900">{item.name}</h3>
                    </div>
                    <span className="text-xs font-mono text-slate-500">{item.eventId}</span>
                  </div>

                  <dl className="mt-3 space-y-1 text-sm text-slate-600">
                    <div>
                      <dt className="inline font-medium text-slate-700">Venue: </dt>
                      <dd className="inline">
                        {item.venue}
                        {item.city ? `, ${item.city}` : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="inline font-medium text-slate-700">Date: </dt>
                      <dd className="inline">{new Date(item.eventDatetime).toLocaleString()}</dd>
                    </div>
                    <div>
                      <dt className="inline font-medium text-slate-700">Price: </dt>
                      <dd className="inline font-semibold text-slate-900">
                        ${item.ticketPrice.toFixed(2)}
                      </dd>
                    </div>
                    <div>
                      <dt className="inline font-medium text-slate-700">Availability: </dt>
                      <dd className="inline">{item.availableSeats} seats available</dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-4">
                  <label className="flex items-center gap-2 text-sm text-slate-700">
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
                      className="w-20 rounded-md border border-slate-300 px-2 py-1 text-sm disabled:bg-slate-100"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={isDisabled}
                    onClick={() => handleBook(item)}
                    className="ml-auto rounded-md bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 transition"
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
