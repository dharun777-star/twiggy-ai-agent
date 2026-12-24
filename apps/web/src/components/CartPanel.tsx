'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { api, ApiClientError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { OrderData, OrderPreviewData } from '@/lib/types';

interface CartPanelProps {
  onOrderPlaced?: (order: OrderData) => void;
  externalPreview?: OrderPreviewData | null;
}

export function CartPanel({ onOrderPlaced, externalPreview }: CartPanelProps) {
  const router = useRouter();
  const { token, cart, setCartDirect, refreshCart } = useAuth();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [preview, setPreview] = useState<OrderPreviewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [highValueChecked, setHighValueChecked] = useState(false);

  const activePreview = externalPreview ?? preview;

  async function handleQty(itemId: string, nextQty: number) {
    if (!token) return;
    setError(null);
    setPreview(null);
    setBusyId(itemId);
    try {
      const updated = await api.updateCartItem(token, itemId, nextQty);
      setCartDirect(updated);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'BUDGET_EXCEEDED') {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to update cart');
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleClear() {
    if (!token) return;
    setError(null);
    setPreview(null);
    setBusyId('clear');
    try {
      const cleared = await api.clearCart(token);
      setCartDirect(cleared);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear cart');
    } finally {
      setBusyId(null);
    }
  }

  async function handlePreview(allowBudgetOverride = false) {
    if (!token) return;
    setError(null);
    setBusyId('preview');
    setHighValueChecked(false);
    try {
      const p = await api.previewOrder(token, allowBudgetOverride);
      setPreview(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to preview order');
    } finally {
      setBusyId(null);
    }
  }

  async function handlePlaceOrder() {
    if (!token || !activePreview) return;
    setError(null);
    setBusyId('place');
    try {
      const placed = await api.placeOrder(token, {
        confirmationId: activePreview.confirmationId,
        confirmHighValueOrder: activePreview.requiresHighValueConfirmation
          ? highValueChecked
          : false,
      });
      setPreview(null);
      await refreshCart();
      if (onOrderPlaced) {
        onOrderPlaced(placed);
      } else {
        router.push('/orders');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to place order');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <aside className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-4 w-4 text-orange-600" />
          <h2 className="text-sm font-semibold text-slate-900">Live Cart</h2>
          {cart && cart.itemCount > 0 && (
            <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-700">
              {cart.itemCount}
            </span>
          )}
        </div>
        {cart && cart.itemCount > 0 && (
          <button
            type="button"
            onClick={handleClear}
            disabled={busyId === 'clear'}
            className="flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-red-600"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {error && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-medium">{error}</p>
              {error.toLowerCase().includes('budget') && (
                <button
                  type="button"
                  onClick={() => handlePreview(true)}
                  className="mt-1.5 font-semibold text-red-800 underline"
                >
                  Preview anyway (override saved budget)
                </button>
              )}
            </div>
          </div>
        )}

        {!cart || cart.items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-orange-500">
              <ShoppingBag className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-slate-800">Your cart is empty</p>
            <p className="mt-1 max-w-[200px] text-xs text-slate-500">
              Ask Genie to find dishes or browse restaurants to start an order.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {cart.restaurant && (
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-900">
                    {cart.restaurant.name}
                  </p>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    {cart.restaurant.isOpen ? 'Open' : 'Closed'}
                  </span>
                </div>
                {cart.estimatedEtaMinutes && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                    <Clock className="h-3 w-3 text-orange-500" />
                    Est. {cart.estimatedEtaMinutes} mins ({cart.distanceKm} km away)
                  </p>
                )}
              </div>
            )}

            <ul className="space-y-2.5">
              {cart.items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-slate-100 p-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-block h-2.5 w-2.5 shrink-0 rounded-sm border ${
                          item.vegType === 'veg'
                            ? 'border-emerald-600 bg-emerald-500'
                            : item.vegType === 'egg'
                              ? 'border-amber-600 bg-amber-500'
                              : 'border-red-600 bg-red-500'
                        }`}
                      />
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {item.dishName}
                      </p>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      ₹{item.unitPriceRupees} × {item.quantity} = ₹{item.lineTotalRupees}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-1 py-0.5">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleQty(item.id, item.quantity - 1)}
                      aria-label={`Decrease ${item.dishName}`}
                      className="rounded p-1 text-slate-600 hover:bg-slate-100"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-5 text-center text-xs font-semibold text-slate-900">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleQty(item.id, item.quantity + 1)}
                      aria-label={`Increase ${item.dishName}`}
                      className="rounded p-1 text-slate-600 hover:bg-slate-100"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            {cart.budgetWarning && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800">
                {cart.budgetWarning}
              </div>
            )}

            <div className="space-y-1.5 border-t border-slate-100 pt-3 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Item Subtotal</span>
                <span>₹{cart.subtotalRupees}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Delivery Fee</span>
                <span>₹{cart.deliveryFeeRupees}</span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 text-sm font-bold text-slate-900">
                <span>Total</span>
                <span>₹{cart.totalRupees}</span>
              </div>
            </div>

            {activePreview && (
              <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-3 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-orange-800">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Order Preview Verified</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-600">
                  Delivering to: {activePreview.deliveryAddress}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Confirmation ID: <code className="font-mono">{activePreview.confirmationId.slice(0, 14)}…</code>
                </p>

                {activePreview.requiresHighValueConfirmation && (
                  <label className="mt-2 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-900">
                    <input
                      type="checkbox"
                      checked={highValueChecked}
                      onChange={(e) => setHighValueChecked(e.target.checked)}
                      className="mt-0.5 rounded border-amber-400 text-orange-600"
                    />
                    <span>
                      I confirm placing this high-value order totaling ₹
                      {activePreview.totalRupees} (&gt; ₹2,000).
                    </span>
                  </label>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {cart && cart.items.length > 0 && (
        <div className="border-t border-slate-100 p-4 space-y-2">
          {!activePreview ? (
            <button
              type="button"
              onClick={() => handlePreview(false)}
              disabled={busyId === 'preview'}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              {busyId === 'preview' ? 'Validating Guardrails...' : 'Preview Order'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePlaceOrder}
              disabled={
                busyId === 'place' ||
                (activePreview.requiresHighValueConfirmation && !highValueChecked)
              }
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-orange-600 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-orange-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {busyId === 'place'
                ? 'Placing Order...'
                : `Confirm & Place Order (₹${activePreview.totalRupees})`}
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
