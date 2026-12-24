import { Router } from 'express';
import { z } from 'zod';
import {
  addToCart,
  clearCart,
  removeCartItem,
  updateCartItemQuantity,
  viewCart,
} from '@twiggy/shared';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';

export const cartRouter = Router();

cartRouter.get('/cart', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const cart = await viewCart(req.authUser!.userId);
    res.json(cart);
  } catch (err) {
    next(err);
  }
});

cartRouter.post('/cart/items', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const cart = await addToCart(req.authUser!.userId, req.body);
    res.status(201).json(cart);
  } catch (err) {
    next(err);
  }
});

const UpdateCartItemSchema = z.object({
  quantity: z.number().int().min(0).max(50),
  allowBudgetOverride: z.boolean().optional(),
});

cartRouter.put('/cart/items/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = UpdateCartItemSchema.parse(req.body);
    const cart = await updateCartItemQuantity(
      req.authUser!.userId,
      String(req.params.id),
      parsed.quantity,
      { allowBudgetOverride: parsed.allowBudgetOverride },
    );
    res.json(cart);
  } catch (err) {
    next(err);
  }
});

cartRouter.delete('/cart/items/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const cart = await removeCartItem(req.authUser!.userId, String(req.params.id));
    res.json(cart);
  } catch (err) {
    next(err);
  }
});

cartRouter.delete('/cart', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const cart = await clearCart(req.authUser!.userId);
    res.json(cart);
  } catch (err) {
    next(err);
  }
});
