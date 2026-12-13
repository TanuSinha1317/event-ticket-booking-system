import { useEffect, useState } from 'react';
import { ApiError } from '../../shared/api';
import { cancelBooking, fetchMyBookings } from './bookings.api';
import type { MyBookingItem } from './bookings.types';

interface MyBookingsViewProps {
  token: string;
}

export function MyBookingsView({ token }: MyBookingsViewProps) {
  const [bookings, setBookings] = useState<MyBookingItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setErrorMessage(null);

    fetchMyBookings(token)
      .then((data) => {
        if (active) {
          setBookings(data.bookings);
        }
      })
      .catch((error) => {
        if (active) {
          setErrorMessage(error instanceof ApiError ? error.message : 'Failed to load bookings');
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

  async function handleCancel(bookingId: number) {
    setErrorMessage(null);
    setCancellingId(bookingId);

    try {
      const { booking } = await cancelBooking(token, bookingId);
      setBookings((prev) =>
        prev.map((item) =>
          item.id === bookingId
            ? { ...item, status: booking.status, cancelledAt: booking.cancelledAt }
            : item
        )
      );
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Failed to cancel booking');
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">My Bookings</h2>
          <p className="mt-1 text-sm text-slate-600">
            Digital ticket records with preserved booking prices and cancellation controls.
          </p>
        </div>
        <span className="rounded-full bg-[#F5F3FF] px-3 py-1 text-xs font-semibold text-[#7C3AED]">
          {bookings.length} {bookings.length === 1 ? 'Ticket' : 'Tickets'}
        </span>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Loading bookings...
        </div>
      ) : bookings.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          You have no bookings yet.
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((item) => {
            const isCancelled = item.status === 'CANCELLED';
            const hasStarted = Date.parse(item.eventDatetime) <= Date.now();
            const isDisabled = isCancelled || hasStarted || cancellingId === item.id;

            return (
              <article
                key={item.id}
                className={`relative overflow-hidden rounded-2xl border shadow-xs transition ${
                  isCancelled
                    ? 'border-slate-200 bg-slate-100/80 text-slate-500'
                    : 'border-slate-200 bg-white text-[#0F172A] hover:border-violet-200 hover:shadow-sm'
                }`}
              >
                <div
                  className={`absolute inset-y-0 left-0 w-1.5 ${
                    isCancelled ? 'bg-slate-400' : 'bg-[#7C3AED]'
                  }`}
                  aria-hidden="true"
                />

                <div className="flex flex-col justify-between gap-4 p-5 pl-6 sm:flex-row sm:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="rounded-md bg-[#F5F3FF] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#7C3AED]">
                        {item.bookingId}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          isCancelled
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-emerald-50 text-[#059669] ring-1 ring-emerald-200'
                        }`}
                      >
                        {item.status}
                      </span>
                      <span className="font-mono text-xs text-slate-400">{item.publicEventId}</span>
                    </div>

                    <h3 className="text-lg font-bold">{item.eventName}</h3>
                    <p className="text-sm text-slate-600">
                      {item.venue} • {new Date(item.eventDatetime).toLocaleString()}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-sm">
                      <span>
                        Quantity: <strong>{item.quantity}</strong>
                      </span>
                      <span>
                        Unit Price: <strong>${item.ticketPrice.toFixed(2)}</strong>
                      </span>
                      <span>
                        Total:{' '}
                        <strong className={isCancelled ? '' : 'text-[#0F172A]'}>
                          ${item.totalAmount.toFixed(2)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center sm:border-l sm:border-dashed sm:border-slate-200 sm:pl-6">
                    <button
                      type="button"
                      disabled={isDisabled}
                      onClick={() => handleCancel(item.id)}
                      className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-500"
                    >
                      Cancel Booking
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
