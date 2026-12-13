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
    <section className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-xl font-semibold text-slate-900">My Bookings</h2>
        <p className="mt-1 text-sm text-slate-600">
          View your booking history, preserved ticket prices, and cancel eligible upcoming bookings.
        </p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-slate-600">Loading bookings...</p>
      ) : bookings.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
          You have no bookings yet.
        </div>
      ) : (
        <div className="space-y-3">
          {bookings.map((item) => {
            const isCancelled = item.status === 'CANCELLED';
            const hasStarted = Date.parse(item.eventDatetime) <= Date.now();
            const isDisabled = isCancelled || hasStarted || cancellingId === item.id;

            return (
              <article
                key={item.id}
                className={`rounded-xl border p-5 shadow-xs ${
                  isCancelled
                    ? 'border-slate-200 bg-slate-100 text-slate-500'
                    : 'border-slate-200 bg-white text-slate-900'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-indigo-700">
                        {item.bookingId}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          isCancelled
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <h3 className="mt-1 text-lg font-semibold">{item.eventName}</h3>
                    <p className="text-sm text-slate-600">
                      {item.venue} • {new Date(item.eventDatetime).toLocaleString()}
                    </p>
                    <p className="mt-1 text-sm">
                      Quantity: <strong>{item.quantity}</strong> • Unit Price:{' '}
                      <strong>${item.ticketPrice.toFixed(2)}</strong> • Total:{' '}
                      <strong>${item.totalAmount.toFixed(2)}</strong>
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isDisabled}
                    onClick={() => handleCancel(item.id)}
                    className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-500 transition"
                  >
                    Cancel Booking
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
