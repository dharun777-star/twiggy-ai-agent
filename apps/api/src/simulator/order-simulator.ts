import { EventEmitter } from 'node:events';
import { OrderStatus, prisma } from '@twiggy/database';
import { advanceOrderStatus, ORDER_TRANSITIONS } from '@twiggy/shared';

export const orderEvents = new EventEmitter();

export function emitOrderUpdate(order: { orderId: string; status: OrderStatus }) {
  orderEvents.emit(`order:${order.orderId}`, order);
}

const ACTIVE_SIMULATOR_STATES: OrderStatus[] = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
];

export async function tickOrderSimulator(minAgeMs = 0): Promise<number> {
  const cutoff = new Date(Date.now() - minAgeMs);
  const activeOrders = await prisma.order.findMany({
    where: {
      status: { in: ACTIVE_SIMULATOR_STATES },
      updatedAt: { lte: cutoff },
    },
    select: { id: true, status: true },
    take: 50,
  });

  let advancedCount = 0;
  for (const order of activeOrders) {
    const nextStates = ORDER_TRANSITIONS[order.status].filter(
      (s) => s !== 'CANCELLED',
    );
    if (nextStates.length === 0) continue;

    try {
      const updated = await advanceOrderStatus(order.id, nextStates[0]);
      emitOrderUpdate(updated);
      advancedCount++;
    } catch (err) {
      console.warn(`[simulator] Failed advancing order ${order.id}:`, err);
    }
  }
  return advancedCount;
}

export function startOrderSimulator(): () => void {
  const enabled = process.env.ORDER_SIMULATOR_ENABLED !== 'false';
  if (!enabled) {
    return () => {};
  }

  const intervalMs = Math.max(
    2000,
    Number(process.env.ORDER_SIMULATOR_INTERVAL_MS ?? 15000),
  );

  const timer = setInterval(() => {
    tickOrderSimulator(intervalMs).catch((err) => {
      console.error('[simulator] Tick error:', err);
    });
  }, intervalMs);

  timer.unref();
  return () => clearInterval(timer);
}
