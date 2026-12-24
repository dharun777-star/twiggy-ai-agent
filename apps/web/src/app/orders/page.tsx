'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Clock,
  FastForward,
  Loader2,
  Package,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { OrderTimeline } from '@/components/OrderTimeline';
import { API_BASE_URL, api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { OrderData } from '@/lib/types';

export default function OrdersPage() {
  const router = useRouter();
  const { token, loading: authLoading } = useAuth();
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!token) return;
    setError(null);
    try {
      const res = await api.listOrders(token);
      setOrders(res.orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load orders');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!authLoading && !token) {
      router.replace('/auth');
      return;
    }
    if (token) {
      loadOrders();
    }
  }, [authLoading, token, router, loadOrders]);

  // Live SSE / polling refresh for active orders
  useEffect(() => {
    if (!token) return;
    const active = orders.filter(
      (o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED',
    );
    if (active.length === 0) return;

    const timer = setInterval(() => {
      loadOrders();
    }, 5000);
    return () => clearInterval(timer);
  }, [orders, token, loadOrders]);

  async function handleCancel(orderId: string) {
    if (!token) return;
    setError(null);
    setBusyOrderId(orderId);
    try {
      await api.cancelOrder(token, orderId, 'Cancelled by user from Orders page');
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel order');
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleAdvance(orderId: string) {
    if (!token) return;
    setError(null);
    setBusyOrderId(orderId);
    try {
      const updated = await api.advanceOrder(token, orderId);
      setOrders((prev) =>
        prev.map((o) => (o.orderId === orderId ? updated : o)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to advance status');
    } finally {
      setBusyOrderId(null);
    }
  }

  const activeOrders = orders.filter(
    (o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED',
  );
  const pastOrders = orders.filter(
    (o) => o.status === 'DELIVERED' || o.status === 'CANCELLED',
  );

  return (
    <div className="min-h-screen bg-[#FAFAFA]">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-950">My Orders</h1>
            <p className="mt-1 text-xs text-slate-500">
              Live order lifecycle tracking ({API_BASE_URL})
            </p>
          </div>
          <button
            type="button"
            onClick={loadOrders}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="h-6 w-6 animate-spin text-orange-600" />
          </div>
        ) : orders.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-12 text-center shadow-sm">
            <Package className="mx-auto h-10 w-10 text-orange-400" />
            <h2 className="mt-3 text-base font-bold text-slate-900">
              No orders placed yet
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Chat with Genie or explore restaurants to place your first order.
            </p>
            <Link
              href="/genie"
              className="mt-4 inline-block rounded-xl bg-orange-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-orange-700"
            >
              Order with Genie
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-8">
            {activeOrders.length > 0 && (
              <section className="space-y-4">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                  Active Orders ({activeOrders.length})
                </h2>
                {activeOrders.map((order) => (
                  <OrderCard
                    key={order.orderId}
                    order={order}
                    busy={busyOrderId === order.orderId}
                    onCancel={() => handleCancel(order.orderId)}
                    onAdvance={() => handleAdvance(order.orderId)}
                  />
                ))}
              </section>
            )}

            {pastOrders.length > 0 && (
              <section className="space-y-4">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                  Previous Orders ({pastOrders.length})
                </h2>
                {pastOrders.map((order) => (
                  <OrderCard
                    key={order.orderId}
                    order={order}
                    busy={busyOrderId === order.orderId}
                    onCancel={() => handleCancel(order.orderId)}
                    onAdvance={() => handleAdvance(order.orderId)}
                  />
                ))}
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

function OrderCard({
  order,
  busy,
  onCancel,
  onAdvance,
}: {
  order: OrderData;
  busy: boolean;
  onCancel: () => void;
  onAdvance: () => void;
}) {
  const isTerminal =
    order.status === 'DELIVERED' || order.status === 'CANCELLED';

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-slate-900">
              {order.orderNumber}
            </span>
            <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-[10px] font-bold text-orange-700">
              {order.status}
            </span>
          </div>
          <h3 className="mt-1 text-base font-bold text-slate-900">
            {order.restaurant.name} ({order.restaurant.city})
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Delivering to: {order.deliveryAddress}
          </p>
        </div>

        <div className="text-right">
          <p className="text-base font-bold text-slate-950">₹{order.totalRupees}</p>
          <p className="flex items-center justify-end gap-1 text-xs text-slate-500">
            <Clock className="h-3.5 w-3.5 text-orange-500" />
            ETA {order.estimatedEtaMinutes} mins
          </p>
        </div>
      </div>

      <div className="my-4">
        <OrderTimeline status={order.status} />
      </div>

      <div className="rounded-xl bg-slate-50 p-3 text-xs">
        <ul className="space-y-1">
          {order.items.map((item) => (
            <li key={item.dishId} className="flex justify-between text-slate-700">
              <span>
                {item.quantity}× {item.dishName}
              </span>
              <span className="font-medium">₹{item.lineTotalRupees}</span>
            </li>
          ))}
          <li className="flex justify-between border-t border-slate-200 pt-1 text-slate-500">
            <span>Delivery Charge</span>
            <span>₹{order.deliveryFeeRupees}</span>
          </li>
        </ul>
      </div>

      {order.statusHistory.length > 0 && (
        <div className="mt-3 space-y-1 text-[11px] text-slate-500">
          {order.statusHistory.map((h, i) => (
            <p key={i}>
              <span className="font-semibold text-slate-700">{h.status}</span> —{' '}
              {h.note ?? 'Updated'} ({new Date(h.createdAt).toLocaleTimeString()})
            </p>
          ))}
        </div>
      )}

      {!isTerminal && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          {order.cancellable && (
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
            >
              <XCircle className="h-3.5 w-3.5" />
              Cancel Order
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={onAdvance}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <FastForward className="h-3.5 w-3.5 text-orange-600" />
            Advance Simulator Stage
          </button>
        </div>
      )}
    </article>
  );
}
