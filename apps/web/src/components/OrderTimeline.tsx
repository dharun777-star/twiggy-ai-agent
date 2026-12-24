'use client';

import { Check, Clock, XCircle } from 'lucide-react';
import type { OrderStatus } from '@/lib/types';

const STEPS: Array<{ key: OrderStatus; label: string }> = [
  { key: 'PLACED', label: 'Placed' },
  { key: 'ACCEPTED', label: 'Accepted' },
  { key: 'PREPARING', label: 'Preparing' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
  { key: 'DELIVERED', label: 'Delivered' },
];

export function OrderTimeline({ status }: { status: OrderStatus }) {
  if (status === 'CANCELLED') {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
        <XCircle className="h-4 w-4" />
        <span>Order Cancelled</span>
      </div>
    );
  }

  const activeIdx = STEPS.findIndex((s) => s.key === status);

  return (
    <div className="flex items-center justify-between gap-1 overflow-x-auto py-2">
      {STEPS.map((step, idx) => {
        const done = idx < activeIdx || status === 'DELIVERED';
        const current = idx === activeIdx && status !== 'DELIVERED';
        return (
          <div key={step.key} className="flex flex-1 items-center">
            <div className="flex flex-col items-center text-center">
              <div
                className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs font-semibold transition-colors ${
                  done
                    ? 'border-emerald-500 bg-emerald-500 text-white'
                    : current
                      ? 'border-orange-500 bg-orange-50 text-orange-600 ring-4 ring-orange-100'
                      : 'border-slate-200 bg-white text-slate-400'
                }`}
              >
                {done ? (
                  <Check className="h-3.5 w-3.5" />
                ) : current ? (
                  <Clock className="h-3.5 w-3.5" />
                ) : (
                  idx + 1
                )}
              </div>
              <span
                className={`mt-1.5 whitespace-nowrap text-[10px] font-medium ${
                  done || current ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                {step.label}
              </span>
            </div>
            {idx < STEPS.length - 1 && (
              <div
                className={`mx-1 h-0.5 flex-1 rounded-full ${
                  idx < activeIdx ? 'bg-emerald-500' : 'bg-slate-200'
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
