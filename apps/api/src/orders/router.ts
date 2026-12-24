import { Router } from 'express';
import { OrderStatus } from '@twiggy/database';
import {
  advanceOrderStatus,
  cancelOrder,
  listOrders,
  placeOrder,
  previewOrder,
  trackOrder,
} from '@twiggy/shared';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { emitOrderUpdate, orderEvents, tickOrderSimulator } from '../simulator/order-simulator.js';

export const ordersRouter = Router();

ordersRouter.post('/orders/preview', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const preview = await previewOrder(req.authUser!.userId, req.body ?? {});
    res.json(preview);
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/orders', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const order = await placeOrder(req.authUser!.userId, req.body);
    emitOrderUpdate(order);
    res.status(201).json(order);
  } catch (err) {
    next(err);
  }
});

ordersRouter.get('/orders', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const orders = await listOrders(req.authUser!.userId);
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

ordersRouter.get('/orders/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const order = await trackOrder(req.authUser!.userId, String(req.params.id));
    res.json(order);
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/orders/:id/cancel', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const cancelled = await cancelOrder(req.authUser!.userId, {
      orderId: String(req.params.id),
      reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
    });
    emitOrderUpdate(cancelled);
    res.json(cancelled);
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/orders/:id/advance', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    // Verify ownership first via trackOrder
    const existing = await trackOrder(req.authUser!.userId, String(req.params.id));
    const targetStatus =
      typeof req.body?.status === 'string'
        ? (req.body.status as OrderStatus)
        : undefined;
    const updated = await advanceOrderStatus(existing.orderId, targetStatus);
    emitOrderUpdate(updated);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/simulator/tick', requireAuth, async (_req: AuthenticatedRequest, res, next) => {
  try {
    const advancedCount = await tickOrderSimulator(0);
    res.json({ advancedCount });
  } catch (err) {
    next(err);
  }
});

ordersRouter.get('/orders/:id/stream', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const initial = await trackOrder(req.authUser!.userId, String(req.params.id));

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const sendEvent = (payload: unknown) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    sendEvent(initial);

    const listener = (updated: unknown) => {
      sendEvent(updated);
    };

    const channel = `order:${initial.orderId}`;
    orderEvents.on(channel, listener);

    const keepAlive = setInterval(() => {
      res.write(': ping\n\n');
    }, 15000);

    req.on('close', () => {
      clearInterval(keepAlive);
      orderEvents.off(channel, listener);
    });
  } catch (err) {
    next(err);
  }
});
