import { Router } from 'express';
import { prisma } from '@twiggy/database';
import {
  calculateDeliveryEta,
  CommerceError,
  getRestaurantMenu,
  getUserContext,
  isDishSafeForAllergens,
  isDishSafeForDiet,
  normalizeAllergens,
  normalizeDietInput,
  paiseToRupees,
  searchRestaurants,
  vegTypeToApiValue,
} from '@twiggy/shared';
import { AuthenticatedRequest, optionalAuth } from '../middleware/auth.js';

export const restaurantsRouter = Router();

async function handleSearch(req: AuthenticatedRequest) {
  const q = req.query;
  const userId = req.authUser?.userId ?? null;

  let publicDiet = undefined;
  if (!userId) {
    if (q.jain === 'true') publicDiet = normalizeDietInput('jain');
    else if (q.veg === 'true') publicDiet = normalizeDietInput('veg');
    else if (typeof q.diet === 'string') publicDiet = normalizeDietInput(q.diet);
  }

  const excludeAllergens =
    typeof q.excludeAllergens === 'string'
      ? normalizeAllergens(q.excludeAllergens.split(','))
      : [];

  return searchRestaurants(
    userId,
    {
      city: typeof q.city === 'string' ? q.city : undefined,
      query: typeof q.query === 'string' ? q.query : typeof q.q === 'string' ? q.q : undefined,
      cuisine: typeof q.cuisine === 'string' ? q.cuisine : undefined,
      maxPrice: q.maxPrice ? Number(q.maxPrice) : undefined,
      minRating: q.minRating ? Number(q.minRating) : undefined,
      spiceLevel: q.spiceLevel !== undefined ? Number(q.spiceLevel) : undefined,
      maxEtaMinutes: q.maxEta ? Number(q.maxEta) : q.maxEtaMinutes ? Number(q.maxEtaMinutes) : undefined,
      includeClosed: q.includeClosed === 'true',
      limit: q.limit ? Number(q.limit) : 25,
    },
    {
      diet: publicDiet,
      allergens: excludeAllergens,
    },
  );
}

restaurantsRouter.get('/restaurants', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await handleSearch(req);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

restaurantsRouter.get('/restaurants/search', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await handleSearch(req);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

restaurantsRouter.get('/restaurants/:id', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await getRestaurantMenu(req.authUser?.userId ?? null, {
      restaurantId: String(req.params.id),
      includeUnsafe: req.query.includeUnsafe === 'true',
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

restaurantsRouter.get('/restaurants/:id/menu', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await getRestaurantMenu(req.authUser?.userId ?? null, {
      restaurantId: String(req.params.id),
      includeUnsafe: req.query.includeUnsafe !== 'false',
      maxPrice: req.query.maxPrice ? Number(req.query.maxPrice) : undefined,
      minSpiceLevel: req.query.minSpiceLevel ? Number(req.query.minSpiceLevel) : undefined,
      maxSpiceLevel: req.query.maxSpiceLevel ? Number(req.query.maxSpiceLevel) : undefined,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

restaurantsRouter.get('/dishes/:id', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const dish = await prisma.dish.findUnique({
      where: { id: String(req.params.id) },
      include: { restaurant: true },
    });

    if (!dish) {
      throw new CommerceError('DISH_NOT_FOUND', `Dish ${req.params.id} not found`, 404);
    }

    const userCtx = req.authUser?.userId
      ? await getUserContext(req.authUser.userId)
      : null;

    let isSafeForUser = true;
    let safetyWarning: string | null = null;

    if (userCtx) {
      const dietCheck = isDishSafeForDiet(dish, userCtx.diet);
      const allergenCheck = isDishSafeForAllergens(dish, userCtx.allergens);
      if (!dietCheck.safe) {
        isSafeForUser = false;
        safetyWarning = dietCheck.reason ?? 'Dietary mismatch';
      } else if (!allergenCheck.safe) {
        isSafeForUser = false;
        safetyWarning = allergenCheck.unknownInfo
          ? 'Unknown allergen information'
          : `Contains allergen(s): ${allergenCheck.conflicts.join(', ')}`;
      }
    }

    const eta = calculateDeliveryEta({
      restaurantLat: dish.restaurant.lat,
      restaurantLng: dish.restaurant.lng,
      deliveryCity: userCtx?.city ?? dish.restaurant.city,
      deliveryLat: userCtx?.deliveryLat,
      deliveryLng: userCtx?.deliveryLng,
      prepMinutes: dish.prepMinutes,
    });

    res.json({
      id: dish.id,
      restaurantId: dish.restaurantId,
      restaurantName: dish.restaurant.name,
      restaurantIsOpen: dish.restaurant.isOpen,
      name: dish.name,
      vegType: vegTypeToApiValue(dish.vegType),
      jainFriendly: dish.jainFriendly,
      spiceLevel: dish.spiceLevel,
      allergens: dish.allergens,
      priceRupees: paiseToRupees(dish.pricePaise),
      prepMinutes: dish.prepMinutes,
      estimatedEtaMinutes: eta.estimatedEtaMinutes,
      deliveryFeeRupees: paiseToRupees(eta.deliveryFeePaise),
      rating: dish.rating,
      isSafeForUser,
      safetyWarning,
    });
  } catch (err) {
    next(err);
  }
});
