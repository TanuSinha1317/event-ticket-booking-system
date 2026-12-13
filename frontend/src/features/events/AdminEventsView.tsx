import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../shared/api';
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  fetchUpcomingEvents,
  updateEvent,
} from './events.api';
import type { EventItem } from './events.types';

interface AdminEventsViewProps {
  token: string;
}

interface EventFormState {
  eventCode: string;
  name: string;
  category: string;
  venue: string;
  city: string;
  organizerName: string;
  description: string;
  eventDatetime: string;
  ticketPrice: string;
  totalCapacity: string;
}

const emptyForm: EventFormState = {
  eventCode: '',
  name: '',
  category: '',
  venue: '',
  city: '',
  organizerName: '',
  description: '',
  eventDatetime: '',
  ticketPrice: '',
  totalCapacity: '',
};

function toDatetimeLocalValue(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function AdminEventsView({ token }: AdminEventsViewProps) {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [form, setForm] = useState<EventFormState>(emptyForm);
  const [editingEventId, setEditingEventId] = useState<number | null>(null);
  const [seatAdditions, setSeatAdditions] = useState<Record<number, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    const data = await fetchUpcomingEvents(token);
    setEvents(data.events);
  }, [token]);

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

  function startEditing(item: EventItem) {
    setEditingEventId(item.id);
    setErrorMessage(null);
    setSuccessMessage(null);
    setForm({
      eventCode: item.eventCode,
      name: item.name,
      category: item.category,
      venue: item.venue,
      city: item.city ?? '',
      organizerName: item.organizerName ?? '',
      description: item.description ?? '',
      eventDatetime: toDatetimeLocalValue(item.eventDatetime),
      ticketPrice: String(item.ticketPrice),
      totalCapacity: String(item.totalCapacity),
    });
  }

  function cancelEditing() {
    setEditingEventId(null);
    setForm(emptyForm);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    try {
      const parsedDate = new Date(form.eventDatetime);
      const isoDatetime = Number.isNaN(parsedDate.getTime())
        ? form.eventDatetime
        : parsedDate.toISOString();

      const payload = {
        eventCode: form.eventCode,
        name: form.name,
        category: form.category,
        venue: form.venue,
        city: form.city || undefined,
        organizerName: form.organizerName || undefined,
        description: form.description || undefined,
        eventDatetime: isoDatetime,
        ticketPrice: Number(form.ticketPrice),
        totalCapacity: Number(form.totalCapacity),
      };

      if (editingEventId !== null) {
        await updateEvent(token, editingEventId, payload);
        setSuccessMessage('Event updated successfully.');
        setEditingEventId(null);
      } else {
        await createEvent(token, payload);
        setSuccessMessage('Event created successfully.');
      }

      setForm(emptyForm);
      await loadEvents();
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Failed to save event');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleAddSeats(eventId: number) {
    setErrorMessage(null);
    setSuccessMessage(null);
    const seats = Number(seatAdditions[eventId] ?? '0');

    try {
      await addEventSeats(token, eventId, seats);
      setSeatAdditions((prev) => ({ ...prev, [eventId]: '' }));
      setSuccessMessage('Seats added successfully.');
      await loadEvents();
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Failed to add seats');
    }
  }

  async function handleDelete(eventId: number) {
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await deleteEvent(token, eventId);
      if (editingEventId === eventId) {
        cancelEditing();
      }
      setSuccessMessage('Event deleted successfully.');
      await loadEvents();
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Failed to delete event');
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">
              {editingEventId !== null ? 'Edit Event' : 'Create New Event'}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Create, update, expand capacity, or soft-delete events.
            </p>
          </div>
          {editingEventId !== null && (
            <span className="rounded-full bg-[#F5F3FF] px-3 py-1 text-xs font-semibold text-[#7C3AED]">
              Editing Mode
            </span>
          )}
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
          >
            {errorMessage}
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-[#059669]"
          >
            {successMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="admin-event-code"
              className="block text-xs font-semibold text-slate-700"
            >
              Event Code
            </label>
            <input
              id="admin-event-code"
              type="text"
              required
              value={form.eventCode}
              onChange={(e) => setForm((prev) => ({ ...prev, eventCode: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
            />
          </div>

          <div>
            <label
              htmlFor="admin-event-name"
              className="block text-xs font-semibold text-slate-700"
            >
              Event Name
            </label>
            <input
              id="admin-event-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
            />
          </div>

          <div>
            <label
              htmlFor="admin-event-category"
              className="block text-xs font-semibold text-slate-700"
            >
              Category
            </label>
            <input
              id="admin-event-category"
              type="text"
              required
              value={form.category}
              onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
            />
          </div>

          <div>
            <label
              htmlFor="admin-event-venue"
              className="block text-xs font-semibold text-slate-700"
            >
              Venue
            </label>
            <input
              id="admin-event-venue"
              type="text"
              required
              value={form.venue}
              onChange={(e) => setForm((prev) => ({ ...prev, venue: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
            />
          </div>

          <div>
            <label
              htmlFor="admin-event-city"
              className="block text-xs font-semibold text-slate-700"
            >
              City
            </label>
            <input
              id="admin-event-city"
              type="text"
              value={form.city}
              onChange={(e) => setForm((prev) => ({ ...prev, city: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
            />
          </div>

          <div>
            <label
              htmlFor="admin-event-organizer"
              className="block text-xs font-semibold text-slate-700"
            >
              Organizer Name
            </label>
            <input
              id="admin-event-organizer"
              type="text"
              value={form.organizerName}
              onChange={(e) => setForm((prev) => ({ ...prev, organizerName: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
            />
          </div>

          <div>
            <label
              htmlFor="admin-event-datetime"
              className="block text-xs font-semibold text-slate-700"
            >
              Date &amp; Time
            </label>
            <input
              id="admin-event-datetime"
              type="datetime-local"
              required
              value={form.eventDatetime}
              onChange={(e) => setForm((prev) => ({ ...prev, eventDatetime: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="admin-event-price"
                className="block text-xs font-semibold text-slate-700"
              >
                Ticket Price
              </label>
              <input
                id="admin-event-price"
                type="number"
                min="0"
                step="0.01"
                required
                value={form.ticketPrice}
                onChange={(e) => setForm((prev) => ({ ...prev, ticketPrice: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
              />
            </div>

            <div>
              <label
                htmlFor="admin-event-capacity"
                className="block text-xs font-semibold text-slate-700"
              >
                Total Capacity
              </label>
              <input
                id="admin-event-capacity"
                type="number"
                min="1"
                step="1"
                required
                value={form.totalCapacity}
                onChange={(e) => setForm((prev) => ({ ...prev, totalCapacity: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="admin-event-description"
              className="block text-xs font-semibold text-slate-700"
            >
              Description
            </label>
            <textarea
              id="admin-event-description"
              rows={2}
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
            />
          </div>

          <div className="sm:col-span-2 flex items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-violet-700 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 disabled:opacity-50"
            >
              {editingEventId !== null ? 'Save Changes' : 'Create Event'}
            </button>

            {editingEventId !== null && (
              <button
                type="button"
                onClick={cancelEditing}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
              >
                Cancel Edit
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-[#0F172A]">Manageable Events</h3>
          <span className="text-xs font-medium text-slate-500">
            {events.length} active upcoming {events.length === 1 ? 'event' : 'events'}
          </span>
        </div>

        {isLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            Loading events...
          </div>
        ) : events.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            No active upcoming events to manage.
          </div>
        ) : (
          events.map((item) => {
            const bookedCount = Math.max(0, item.totalCapacity - item.availableSeats);

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300"
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#7C3AED]">
                        {item.eventId}
                      </span>
                      <span className="rounded-md bg-[#F5F3FF] px-2 py-0.5 font-mono text-xs font-medium text-[#7C3AED]">
                        {item.eventCode}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700">
                        {item.category}
                      </span>
                    </div>

                    <h4 className="text-lg font-bold text-[#0F172A]">{item.name}</h4>
                    <p className="text-sm text-slate-600">
                      {item.venue}
                      {item.city ? `, ${item.city}` : ''} •{' '}
                      {new Date(item.eventDatetime).toLocaleString()}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-sm">
                      <span className="text-slate-700">
                        Price:{' '}
                        <strong className="text-[#0F172A]">${item.ticketPrice.toFixed(2)}</strong>
                      </span>
                      <span className="text-slate-700">
                        Capacity: <strong className="text-[#0F172A]">{item.totalCapacity}</strong>{' '}
                        (Booked: <strong>{bookedCount}</strong>)
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-[#059669]">
                        {item.availableSeats} / {item.totalCapacity} seats available
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 lg:border-t-0 lg:pt-0">
                    <input
                      type="number"
                      min={1}
                      step={1}
                      aria-label={`Add seats for ${item.name}`}
                      placeholder="Seats"
                      value={seatAdditions[item.id] ?? ''}
                      onChange={(e) =>
                        setSeatAdditions((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-[#0F172A] focus:border-[#7C3AED] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/20"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddSeats(item.id)}
                      className="rounded-lg border border-violet-300 bg-[#F5F3FF] px-3.5 py-2 text-sm font-semibold text-[#7C3AED] hover:bg-violet-100 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
                    >
                      Add Seats
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditing(item)}
                      className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-[#0F172A] hover:bg-slate-50 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-sm font-semibold text-red-700 hover:bg-red-100 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
