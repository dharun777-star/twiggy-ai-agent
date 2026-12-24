import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '@twiggy/database';
import {
  CITY_COORDINATES,
  CommerceError,
  dietToApiValue,
  EvalTokenRequestSchema,
  getUserContext,
  LoginRequestSchema,
  normalizeAllergens,
  normalizeCity,
  normalizeDietInput,
  paiseToRupees,
  RegisterRequestSchema,
  rupeesToPaise,
  signAccessToken,
} from '@twiggy/shared';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';

export const authRouter = Router();

authRouter.post('/auth/register', async (req, res, next) => {
  try {
    const input = RegisterRequestSchema.parse(req.body);
    const emailLower = input.email.trim().toLowerCase();

    const existing = await prisma.user.findUnique({
      where: { email: emailLower },
    });
    if (existing) {
      throw new CommerceError(
        'EMAIL_ALREADY_EXISTS',
        'An account with this email already exists',
        409,
      );
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const city = normalizeCity(input.city);
    const cityFallback = CITY_COORDINATES[city] ?? CITY_COORDINATES.Bengaluru;
    const diet = normalizeDietInput(input.diet);
    const allergens = normalizeAllergens(input.allergens);
    const defaultBudgetPaise =
      typeof input.budget === 'number' ? rupeesToPaise(input.budget) : 50000;

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: emailLower,
          passwordHash,
          name: input.name.trim(),
          isEvalUser: false,
          profile: {
            create: {
              diet,
              allergens,
              city,
              defaultBudgetPaise,
            },
          },
          addresses: {
            create: {
              label: 'Home',
              addressLine: input.addressLine?.trim() ?? cityFallback.defaultAddressLine,
              city,
              lat: cityFallback.lat,
              lng: cityFallback.lng,
              isDefault: true,
            },
          },
        },
      });
      return created;
    });

    const token = await signAccessToken({
      userId: user.id,
      email: user.email,
      isEvalUser: false,
    });

    const context = await getUserContext(user.id);
    res.status(201).json({
      token,
      user: {
        id: context.userId,
        name: context.name,
        email: context.email,
        diet: dietToApiValue(context.diet),
        allergens: context.allergens,
        city: context.city,
        defaultBudgetRupees: context.defaultBudgetPaise
          ? paiseToRupees(context.defaultBudgetPaise)
          : null,
        deliveryAddress: context.deliveryAddress,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/auth/login', async (req, res, next) => {
  try {
    const input = LoginRequestSchema.parse(req.body);
    const emailLower = input.email.trim().toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email: emailLower },
    });

    if (!user) {
      throw new CommerceError(
        'INVALID_CREDENTIALS',
        'Invalid email or password',
        401,
      );
    }

    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) {
      throw new CommerceError(
        'INVALID_CREDENTIALS',
        'Invalid email or password',
        401,
      );
    }

    const token = await signAccessToken({
      userId: user.id,
      email: user.email,
      isEvalUser: user.isEvalUser,
    });

    const context = await getUserContext(user.id);
    res.json({
      token,
      user: {
        id: context.userId,
        name: context.name,
        email: context.email,
        diet: dietToApiValue(context.diet),
        allergens: context.allergens,
        city: context.city,
        defaultBudgetRupees: context.defaultBudgetPaise
          ? paiseToRupees(context.defaultBudgetPaise)
          : null,
        deliveryAddress: context.deliveryAddress,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/auth/logout', (_req, res) => {
  res.json({ success: true, message: 'Logged out successfully' });
});

authRouter.get('/auth/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const context = await getUserContext(req.authUser!.userId);
    res.json({
      user: {
        id: context.userId,
        name: context.name,
        email: context.email,
        diet: dietToApiValue(context.diet),
        allergens: context.allergens,
        city: context.city,
        defaultBudgetRupees: context.defaultBudgetPaise
          ? paiseToRupees(context.defaultBudgetPaise)
          : null,
        deliveryAddress: context.deliveryAddress,
        deliveryLat: context.deliveryLat,
        deliveryLng: context.deliveryLng,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Mandatory automated evaluation token endpoint:
 * Creates a fresh isolated user per request with the requested profile
 * and returns a live Bearer token accepted by both Commerce API and /mcp.
 */
authRouter.post('/eval/token', async (req, res, next) => {
  try {
    const input = EvalTokenRequestSchema.parse(req.body);
    const city = normalizeCity(input.city);
    const cityFallback = CITY_COORDINATES[city] ?? CITY_COORDINATES.Bengaluru;
    const diet = normalizeDietInput(input.diet);
    const allergens = normalizeAllergens(input.allergens);
    const defaultBudgetPaise =
      typeof input.budget === 'number' ? rupeesToPaise(input.budget) : null;

    const uniqueSuffix = crypto.randomUUID();
    const evalEmail = `eval-${uniqueSuffix}@eval.twiggygenie.ai`;
    const randomPasswordHash = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 6);

    const user = await prisma.$transaction(async (tx) => {
      return tx.user.create({
        data: {
          email: evalEmail,
          passwordHash: randomPasswordHash,
          name: `Eval User ${uniqueSuffix.slice(0, 8)}`,
          isEvalUser: true,
          profile: {
            create: {
              diet,
              allergens,
              city,
              defaultBudgetPaise,
            },
          },
          addresses: {
            create: {
              label: 'Eval Delivery',
              addressLine: cityFallback.defaultAddressLine,
              city,
              lat: cityFallback.lat,
              lng: cityFallback.lng,
              isDefault: true,
            },
          },
        },
      });
    });

    const token = await signAccessToken({
      userId: user.id,
      email: user.email,
      isEvalUser: true,
    });

    res.status(201).json({ token });
  } catch (err) {
    next(err);
  }
});
