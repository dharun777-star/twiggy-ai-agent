import { Router } from 'express';
import { prisma } from '@twiggy/database';
import {
  CITY_COORDINATES,
  dietToApiValue,
  getUserContext,
  normalizeAllergens,
  normalizeCity,
  normalizeDietInput,
  paiseToRupees,
  rupeesToPaise,
  UpdateProfileRequestSchema,
} from '@twiggy/shared';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';

export const usersRouter = Router();

usersRouter.get('/profile', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const context = await getUserContext(req.authUser!.userId);
    const preferences = await prisma.userPreference.findMany({
      where: { userId: context.userId },
      select: { key: true, value: true },
    });

    res.json({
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
      preferences,
    });
  } catch (err) {
    next(err);
  }
});

usersRouter.put('/profile', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = UpdateProfileRequestSchema.parse(req.body);
    const userId = req.authUser!.userId;
    const current = await getUserContext(userId);

    const nextCity = input.city ? normalizeCity(input.city) : current.city;
    const cityFallback = CITY_COORDINATES[nextCity] ?? CITY_COORDINATES.Bengaluru;

    await prisma.$transaction(async (tx) => {
      if (input.name) {
        await tx.user.update({
          where: { id: userId },
          data: { name: input.name.trim() },
        });
      }

      await tx.userProfile.upsert({
        where: { userId },
        update: {
          ...(input.diet ? { diet: normalizeDietInput(input.diet) } : {}),
          ...(input.allergens !== undefined
            ? { allergens: normalizeAllergens(input.allergens) }
            : {}),
          ...(input.city ? { city: nextCity } : {}),
          ...(input.defaultBudget !== undefined
            ? {
                defaultBudgetPaise:
                  input.defaultBudget === null
                    ? null
                    : rupeesToPaise(input.defaultBudget),
              }
            : {}),
        },
        create: {
          userId,
          diet: input.diet ? normalizeDietInput(input.diet) : current.diet,
          allergens: input.allergens
            ? normalizeAllergens(input.allergens)
            : current.allergens,
          city: nextCity,
          defaultBudgetPaise:
            input.defaultBudget !== undefined
              ? input.defaultBudget === null
                ? null
                : rupeesToPaise(input.defaultBudget)
              : current.defaultBudgetPaise,
        },
      });

      if (input.addressLine !== undefined || input.city !== undefined) {
        const existingAddress = await tx.address.findFirst({
          where: { userId, isDefault: true },
        });

        const nextLine =
          input.addressLine?.trim() ??
          (input.city && input.city !== current.city
            ? cityFallback.defaultAddressLine
            : current.deliveryAddress);

        const nextLat =
          input.lat !== undefined
            ? input.lat
            : input.city && input.city !== current.city
              ? cityFallback.lat
              : current.deliveryLat;

        const nextLng =
          input.lng !== undefined
            ? input.lng
            : input.city && input.city !== current.city
              ? cityFallback.lng
              : current.deliveryLng;

        if (existingAddress) {
          await tx.address.update({
            where: { id: existingAddress.id },
            data: {
              addressLine: nextLine,
              city: nextCity,
              lat: nextLat,
              lng: nextLng,
            },
          });
        } else {
          await tx.address.create({
            data: {
              userId,
              label: 'Home',
              addressLine: nextLine,
              city: nextCity,
              lat: nextLat,
              lng: nextLng,
              isDefault: true,
            },
          });
        }
      }
    });

    const updated = await getUserContext(userId);
    res.json({
      id: updated.userId,
      name: updated.name,
      email: updated.email,
      diet: dietToApiValue(updated.diet),
      allergens: updated.allergens,
      city: updated.city,
      defaultBudgetRupees: updated.defaultBudgetPaise
        ? paiseToRupees(updated.defaultBudgetPaise)
        : null,
      deliveryAddress: updated.deliveryAddress,
      deliveryLat: updated.deliveryLat,
      deliveryLng: updated.deliveryLng,
    });
  } catch (err) {
    next(err);
  }
});
