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
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-xl font-semibold text-slate-900">
          {editingEventId !== null ? 'Edit Event' : 'Create New Event'}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Create, update, expand capacity, or soft-delete events.
        </p>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {errorMessage}
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            {successMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="admin-event-code" className="block text-xs font-medium text-slate-700">
              Event Code
            </label>
            <input
              id="admin-event-code"
              type="text"
              required
              value={form.eventCode}
              onChange={(e) => setForm((prev) => ({ ...prev, eventCode: e.target.value }))}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="admin-event-name" className="block text-xs font-medium text-slate-700">
              Event Name
            </label>
            <input
              id="admin-event-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="admin-event-category"
              className="block text-xs font-medium text-slate-700"
            >
              Category
            </label>
            <input
              id="admin-event-category"
              type="text"
              required
              value={form.category}
              onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="admin-event-venue" className="block text-xs font-medium text-slate-700">
              Venue
            </label>
            <input
              id="admin-event-venue"
              type="text"
              required
              value={form.venue}
              onChange={(e) => setForm((prev) => ({ ...prev, venue: e.target.value }))}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="admin-event-city" className="block text-xs font-medium text-slate-700">
              City
            </label>
            <input
              id="admin-event-city"
              type="text"
              value={form.city}
              onChange={(e) => setForm((prev) => ({ ...prev, city: e.target.value }))}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="admin-event-organizer"
              className="block text-xs font-medium text-slate-700"
            >
              Organizer Name
            </label>
            <input
              id="admin-event-organizer"
              type="text"
              value={form.organizerName}
              onChange={(e) => setForm((prev) => ({ ...prev, organizerName: e.target.value }))}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="admin-event-datetime"
              className="block text-xs font-medium text-slate-700"
            >
              Date &amp; Time
            </label>
            <input
              id="admin-event-datetime"
              type="datetime-local"
              required
              value={form.eventDatetime}
              onChange={(e) => setForm((prev) => ({ ...prev, eventDatetime: e.target.value }))}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="admin-event-price"
                className="block text-xs font-medium text-slate-700"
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
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="admin-event-capacity"
                className="block text-xs font-medium text-slate-700"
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
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="admin-event-description"
              className="block text-xs font-medium text-slate-700"
            >
              Description
            </label>
            <textarea
              id="admin-event-description"
              rows={2}
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div className="sm:col-span-2 flex items-center gap-3">
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 transition"
            >
              {editingEventId !== null ? 'Save Changes' : 'Create Event'}
            </button>

            {editingEventId !== null && (
              <button
                type="button"
                onClick={cancelEditing}
                className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
              >
                Cancel Edit
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-slate-900">Manageable Events</h3>

        {isLoading ? (
          <p className="text-sm text-slate-600">Loading events...</p>
        ) : events.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
            No active upcoming events to manage.
          </div>
        ) : (
          events.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-500">{item.eventId}</span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">
                      {item.eventCode}
                    </span>
                  </div>
                  <h4 className="mt-1 text-lg font-semibold text-slate-900">{item.name}</h4>
                  <p className="text-sm text-slate-600">
                    {item.venue}
                    {item.city ? `, ${item.city}` : ''} •{' '}
                    {new Date(item.eventDatetime).toLocaleString()}
                  </p>
                  <p className="mt-1 text-sm text-slate-700">
                    Price: <strong>${item.ticketPrice.toFixed(2)}</strong> •{' '}
                    <strong>
                      {item.availableSeats} / {item.totalCapacity} seats available
                    </strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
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
                    className="w-24 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddSeats(item.id)}
                    className="rounded-md border border-indigo-300 px-3 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-50 transition"
                  >
                    Add Seats
                  </button>
                  <button
                    type="button"
                    onClick={() => startEditing(item)}
                    className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    className="rounded-md border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 transition"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
