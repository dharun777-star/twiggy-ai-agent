import crypto from 'node:crypto';
import {
  DietType,
  OrderStatus,
  Prisma,
  prisma,
} from '@twiggy/database';
import {
  CANCELLABLE_ORDER_STATUSES,
  CITY_COORDINATES,
  DEFAULT_CONFIRMATION_TTL_SECONDS,
  HIGH_VALUE_THRESHOLD_PAISE,
  ORDER_TRANSITIONS,
} from './constants.js';
import { CommerceError } from './errors.js';
import { calculateDeliveryEta } from './eta.js';
import {
  assertDishSafeForUser,
  evaluateBudget,
  isDishSafeForAllergens,
  isDishSafeForDiet,
} from './guardrails.js';
import {
  dietToApiValue,
  normalizeAllergens,
  normalizeCity,
  paiseToRupees,
  rupeesToPaise,
  sanitizeUntrustedDescription,
  vegTypeToApiValue,
} from './normalizers.js';
import {
  AddToCartInputSchema,
  CancelOrderInputSchema,
  GetMenuInputSchema,
  PlaceOrderInputSchema,
  PreviewOrderInputSchema,
  SearchRestaurantsInputSchema,
} from './schemas.js';
import { z } from 'zod';

export interface ResolvedUserContext {
  userId: string;
  name: string;
  email: string;
  diet: DietType;
  allergens: string[];
  city: string;
  defaultBudgetPaise: number | null;
  deliveryAddress: string;
  deliveryLat: number;
  deliveryLng: number;
  addressId: string | null;
}

export async function getUserContext(userId: string): Promise<ResolvedUserContext> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      profile: true,
      addresses: {
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
        take: 1,
      },
    },
  });

  if (!user) {
    throw new CommerceError('UNAUTHORIZED', 'Authenticated user not found', 401);
  }

  const city = normalizeCity(user.profile?.city ?? 'Bengaluru');
  const cityFallback = CITY_COORDINATES[city] ?? CITY_COORDINATES.Bengaluru;
  const address = user.addresses[0];

  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    diet: user.profile?.diet ?? 'VEG',
    allergens: normalizeAllergens(user.profile?.allergens ?? []),
    city,
    defaultBudgetPaise: user.profile?.defaultBudgetPaise ?? null,
    deliveryAddress: address?.addressLine ?? cityFallback.defaultAddressLine,
    deliveryLat: address?.lat ?? cityFallback.lat,
    deliveryLng: address?.lng ?? cityFallback.lng,
    addressId: address?.id ?? null,
  };
}

export async function searchRestaurants(
  userId: string | null,
  rawInput: z.input<typeof SearchRestaurantsInputSchema>,
  publicOverrides?: {
    diet?: DietType;
    allergens?: string[];
  },
) {
  const input = SearchRestaurantsInputSchema.parse(rawInput);
  const userCtx = userId ? await getUserContext(userId) : null;

  const effectiveCity = normalizeCity(
    input.city ?? userCtx?.city ?? 'Bengaluru',
  );
  const effectiveDiet: DietType =
    userCtx?.diet ?? publicOverrides?.diet ?? 'VEG';
  const effectiveAllergens = userCtx
    ? userCtx.allergens
    : normalizeAllergens(publicOverrides?.allergens ?? []);

  const deliveryLat = userCtx?.deliveryLat ?? CITY_COORDINATES[effectiveCity]?.lat ?? null;
  const deliveryLng = userCtx?.deliveryLng ?? CITY_COORDINATES[effectiveCity]?.lng ?? null;

  const where: Prisma.RestaurantWhereInput = {
    city: { equals: effectiveCity, mode: 'insensitive' },
    ...(input.includeClosed ? {} : { isOpen: true }),
    ...(input.cuisine
      ? { cuisine: { equals: input.cuisine.trim(), mode: 'insensitive' } }
      : {}),
    ...(typeof input.minRating === 'number'
      ? { rating: { gte: input.minRating } }
      : {}),
  };

  const restaurants = await prisma.restaurant.findMany({
    where,
    include: {
      dishes: {
        where: { isAvailable: true },
        orderBy: [{ rating: 'desc' }, { pricePaise: 'asc' }],
      },
    },
    orderBy: [{ isOpen: 'desc' }, { rating: 'desc' }],
  });

  const queryLower = input.query?.trim().toLowerCase() ?? '';
  const maxPricePaise =
    typeof input.maxPrice === 'number' ? rupeesToPaise(input.maxPrice) : null;

  const results = [];

  for (const r of restaurants) {
    const restaurantMatchesQuery =
      !queryLower ||
      r.name.toLowerCase().includes(queryLower) ||
      r.cuisine.toLowerCase().includes(queryLower) ||
      r.description.toLowerCase().includes(queryLower);

    // Filter dishes for user safety + query + price + spice
    const safeDishes = r.dishes.filter((d) => {
      if (!isDishSafeForDiet(d, effectiveDiet).safe) return false;
      if (!isDishSafeForAllergens(d, effectiveAllergens).safe) return false;
      if (maxPricePaise !== null && d.pricePaise > maxPricePaise) return false;
      if (typeof input.spiceLevel === 'number' && d.spiceLevel < input.spiceLevel) {
        return false;
      }
      if (queryLower && !restaurantMatchesQuery) {
        return (
          d.name.toLowerCase().includes(queryLower) ||
          r.cuisine.toLowerCase().includes(queryLower)
        );
      }
      return true;
    });

    if (safeDishes.length === 0) {
      continue;
    }

    const fastestPrep = Math.min(...safeDishes.map((d) => d.prepMinutes));
    const eta = calculateDeliveryEta({
      restaurantLat: r.lat,
      restaurantLng: r.lng,
      deliveryCity: effectiveCity,
      deliveryLat,
      deliveryLng,
      prepMinutes: fastestPrep,
    });

    if (
      typeof input.maxEtaMinutes === 'number' &&
      eta.estimatedEtaMinutes > input.maxEtaMinutes
    ) {
      continue;
    }

    results.push({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: sanitizeUntrustedDescription(r.description),
      rating: r.rating,
      openHours: r.openHours,
      isOpen: r.isOpen,
      priceBand: r.priceBand,
      estimatedEtaMinutes: eta.estimatedEtaMinutes,
      distanceKm: eta.distanceKm,
      deliveryFeeRupees: paiseToRupees(eta.deliveryFeePaise),
      matchingSafeDishesCount: safeDishes.length,
      sampleSafeDishes: safeDishes.slice(0, 4).map((d) => ({
        id: d.id,
        name: d.name,
        priceRupees: paiseToRupees(d.pricePaise),
        spiceLevel: d.spiceLevel,
        vegType: vegTypeToApiValue(d.vegType),
        jainFriendly: d.jainFriendly,
        prepMinutes: d.prepMinutes,
      })),
    });
  }

  // Sort by open status, rating, then ETA
  results.sort((a, b) => {
    if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
    if (b.rating !== a.rating) return b.rating - a.rating;
    return a.estimatedEtaMinutes - b.estimatedEtaMinutes;
  });

  const limited = results.slice(0, input.limit);

  return {
    city: effectiveCity,
    appliedDiet: dietToApiValue(effectiveDiet),
    excludedAllergens: effectiveAllergens,
    totalFound: results.length,
    restaurants: limited,
  };
}

export async function getRestaurantMenu(
  userId: string | null,
  rawInput: z.input<typeof GetMenuInputSchema>,
) {
  const input = GetMenuInputSchema.parse(rawInput);
  const userCtx = userId ? await getUserContext(userId) : null;

  const restaurant = await prisma.restaurant.findUnique({
    where: { id: input.restaurantId },
    include: {
      dishes: {
        where: { isAvailable: true },
        orderBy: [{ rating: 'desc' }, { pricePaise: 'asc' }],
      },
    },
  });

  if (!restaurant) {
    throw new CommerceError(
      'RESTAURANT_NOT_FOUND',
      `Restaurant ${input.restaurantId} not found`,
      404,
    );
  }

  const maxPricePaise =
    typeof input.maxPrice === 'number' ? rupeesToPaise(input.maxPrice) : null;

  const baseEta = calculateDeliveryEta({
    restaurantLat: restaurant.lat,
    restaurantLng: restaurant.lng,
    deliveryCity: userCtx?.city ?? restaurant.city,
    deliveryLat: userCtx?.deliveryLat,
    deliveryLng: userCtx?.deliveryLng,
    prepMinutes:
      restaurant.dishes.length > 0
        ? Math.min(...restaurant.dishes.map((d) => d.prepMinutes))
        : 15,
  });

  const dishes = [];
  for (const d of restaurant.dishes) {
    if (maxPricePaise !== null && d.pricePaise > maxPricePaise) continue;
    if (
      typeof input.minSpiceLevel === 'number' &&
      d.spiceLevel < input.minSpiceLevel
    ) {
      continue;
    }
    if (
      typeof input.maxSpiceLevel === 'number' &&
      d.spiceLevel > input.maxSpiceLevel
    ) {
      continue;
    }

    let isSafeForUser = true;
    let safetyWarning: string | null = null;

    if (userCtx) {
      const dietCheck = isDishSafeForDiet(d, userCtx.diet);
      const allergenCheck = isDishSafeForAllergens(d, userCtx.allergens);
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

    if (!input.includeUnsafe && !isSafeForUser) {
      continue;
    }

    const dishEta = calculateDeliveryEta({
      restaurantLat: restaurant.lat,
      restaurantLng: restaurant.lng,
      deliveryCity: userCtx?.city ?? restaurant.city,
      deliveryLat: userCtx?.deliveryLat,
      deliveryLng: userCtx?.deliveryLng,
      prepMinutes: d.prepMinutes,
    });

    dishes.push({
      id: d.id,
      restaurantId: d.restaurantId,
      name: d.name,
      vegType: vegTypeToApiValue(d.vegType),
      jainFriendly: d.jainFriendly,
      spiceLevel: d.spiceLevel,
      allergens: d.allergens,
      priceRupees: paiseToRupees(d.pricePaise),
      prepMinutes: d.prepMinutes,
      estimatedEtaMinutes: dishEta.estimatedEtaMinutes,
      rating: d.rating,
      isSafeForUser,
      safetyWarning,
    });
  }

  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      description: sanitizeUntrustedDescription(restaurant.description),
      rating: restaurant.rating,
      openHours: restaurant.openHours,
      isOpen: restaurant.isOpen,
      estimatedEtaMinutes: baseEta.estimatedEtaMinutes,
      deliveryFeeRupees: paiseToRupees(baseEta.deliveryFeePaise),
    },
    dishes,
  };
}

async function buildCartView(
  userCtx: ResolvedUserContext,
  budgetLimitPaise?: number | null,
) {
  const cart = await prisma.cart.findUnique({
    where: { userId: userCtx.userId },
    include: {
      restaurant: true,
      items: {
        include: { dish: true },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!cart || cart.items.length === 0 || !cart.restaurant) {
    return {
      cartId: cart?.id ?? null,
      restaurant: null,
      items: [],
      itemCount: 0,
      subtotalRupees: 0,
      deliveryFeeRupees: 0,
      totalRupees: 0,
      estimatedEtaMinutes: null,
      distanceKm: null,
      budgetWarning: null,
    };
  }

  const maxPrepMinutes = Math.max(...cart.items.map((i) => i.dish.prepMinutes));
  const eta = calculateDeliveryEta({
    restaurantLat: cart.restaurant.lat,
    restaurantLng: cart.restaurant.lng,
    deliveryCity: userCtx.city,
    deliveryLat: userCtx.deliveryLat,
    deliveryLng: userCtx.deliveryLng,
    prepMinutes: maxPrepMinutes,
  });

  const subtotalPaise = cart.items.reduce(
    (sum, item) => sum + item.dish.pricePaise * item.quantity,
    0,
  );

  const effectiveBudget =
    budgetLimitPaise !== undefined
      ? budgetLimitPaise
      : userCtx.defaultBudgetPaise;
  const budgetEval = evaluateBudget({
    subtotalPaise,
    deliveryFeePaise: eta.deliveryFeePaise,
    budgetPaise: effectiveBudget,
  });

  return {
    cartId: cart.id,
    restaurant: {
      id: cart.restaurant.id,
      name: cart.restaurant.name,
      city: cart.restaurant.city,
      isOpen: cart.restaurant.isOpen,
    },
    items: cart.items.map((item) => ({
      id: item.id,
      dishId: item.dishId,
      dishName: item.dish.name,
      vegType: vegTypeToApiValue(item.dish.vegType),
      jainFriendly: item.dish.jainFriendly,
      spiceLevel: item.dish.spiceLevel,
      allergens: item.dish.allergens,
      quantity: item.quantity,
      unitPriceRupees: paiseToRupees(item.dish.pricePaise),
      lineTotalRupees: paiseToRupees(item.dish.pricePaise * item.quantity),
      prepMinutes: item.dish.prepMinutes,
    })),
    itemCount: cart.items.reduce((sum, item) => sum + item.quantity, 0),
    subtotalRupees: paiseToRupees(subtotalPaise),
    deliveryFeeRupees: paiseToRupees(eta.deliveryFeePaise),
    totalRupees: paiseToRupees(subtotalPaise + eta.deliveryFeePaise),
    estimatedEtaMinutes: eta.estimatedEtaMinutes,
    distanceKm: eta.distanceKm,
    budgetWarning: budgetEval.withinBudget ? null : budgetEval.message ?? null,
  };
}

export async function viewCart(userId: string) {
  const userCtx = await getUserContext(userId);
  return buildCartView(userCtx);
}

export async function addToCart(
  userId: string,
  rawInput: z.input<typeof AddToCartInputSchema>,
) {
  const input = AddToCartInputSchema.parse(rawInput);
  const userCtx = await getUserContext(userId);

  const dish = await prisma.dish.findUnique({
    where: { id: input.dishId },
    include: { restaurant: true },
  });

  if (!dish) {
    throw new CommerceError('DISH_NOT_FOUND', `Dish ${input.dishId} not found`, 404);
  }

  if (!dish.restaurant.isOpen) {
    throw new CommerceError(
      'RESTAURANT_CLOSED',
      `Restaurant "${dish.restaurant.name}" (${dish.restaurant.id}) is currently closed and cannot accept orders.`,
      400,
    );
  }

  // Enforce dietary & allergen guardrails in backend unconditionally
  assertDishSafeForUser(
    {
      id: dish.id,
      name: dish.name,
      vegType: dish.vegType,
      jainFriendly: dish.jainFriendly,
      allergens: dish.allergens,
      allergenInfoKnown: dish.allergenInfoKnown,
      isAvailable: dish.isAvailable,
    },
    {
      diet: userCtx.diet,
      allergens: userCtx.allergens,
      defaultBudgetPaise: userCtx.defaultBudgetPaise,
    },
  );

  const effectiveBudgetPaise =
    typeof input.maxBudgetRupees === 'number'
      ? rupeesToPaise(input.maxBudgetRupees)
      : userCtx.defaultBudgetPaise;

  await prisma.$transaction(async (tx) => {
    let cart = await tx.cart.findUnique({
      where: { userId: userCtx.userId },
      include: { items: { include: { dish: true } } },
    });

    if (!cart) {
      cart = await tx.cart.create({
        data: { userId: userCtx.userId, restaurantId: dish.restaurantId },
        include: { items: { include: { dish: true } } },
      });
    }

    if (
      cart.items.length > 0 &&
      cart.restaurantId &&
      cart.restaurantId !== dish.restaurantId
    ) {
      if (input.mode === 'replace_cart') {
        await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
        cart.items = [];
      } else {
        throw new CommerceError(
          'DIFFERENT_RESTAURANT',
          `Your cart currently contains items from another restaurant (${cart.restaurantId}). Clear the cart or set mode="replace_cart" to switch to ${dish.restaurant.name}.`,
          409,
          { currentRestaurantId: cart.restaurantId, targetRestaurantId: dish.restaurantId },
        );
      }
    }

    const existingItem = cart.items.find((i) => i.dishId === dish.id);
    const nextQty =
      input.mode === 'set' || input.mode === 'replace_cart'
        ? input.quantity
        : (existingItem?.quantity ?? 0) + input.quantity;

    // Projected subtotal & ETA
    let projectedSubtotalPaise = dish.pricePaise * nextQty;
    let maxPrepMinutes = dish.prepMinutes;
    for (const item of cart.items) {
      if (item.dishId === dish.id) continue;
      projectedSubtotalPaise += item.dish.pricePaise * item.quantity;
      if (item.dish.prepMinutes > maxPrepMinutes) {
        maxPrepMinutes = item.dish.prepMinutes;
      }
    }

    const eta = calculateDeliveryEta({
      restaurantLat: dish.restaurant.lat,
      restaurantLng: dish.restaurant.lng,
      deliveryCity: userCtx.city,
      deliveryLat: userCtx.deliveryLat,
      deliveryLng: userCtx.deliveryLng,
      prepMinutes: maxPrepMinutes,
    });

    const budgetCheck = evaluateBudget({
      subtotalPaise: projectedSubtotalPaise,
      deliveryFeePaise: eta.deliveryFeePaise,
      budgetPaise: effectiveBudgetPaise,
    });

    if (!budgetCheck.withinBudget && !input.allowBudgetOverride) {
      throw new CommerceError(
        'BUDGET_EXCEEDED',
        budgetCheck.message ?? 'Budget exceeded',
        400,
        {
          subtotalRupees: paiseToRupees(budgetCheck.subtotalPaise),
          deliveryFeeRupees: paiseToRupees(budgetCheck.deliveryFeePaise),
          totalRupees: paiseToRupees(budgetCheck.totalPaise),
          budgetRupees: budgetCheck.budgetPaise
            ? paiseToRupees(budgetCheck.budgetPaise)
            : null,
          exceededByDeliveryFee: budgetCheck.exceededByDeliveryFee,
        },
      );
    }

    await tx.cart.update({
      where: { id: cart.id },
      data: { restaurantId: dish.restaurantId },
    });

    await tx.cartItem.upsert({
      where: {
        cartId_dishId: { cartId: cart.id, dishId: dish.id },
      },
      update: {
        quantity: nextQty,
        unitPricePaise: dish.pricePaise,
      },
      create: {
        cartId: cart.id,
        dishId: dish.id,
        quantity: nextQty,
        unitPricePaise: dish.pricePaise,
      },
    });
  });

  return buildCartView(userCtx, effectiveBudgetPaise);
}

export async function updateCartItemQuantity(
  userId: string,
  itemIdOrDishId: string,
  quantity: number,
  options?: { allowBudgetOverride?: boolean },
) {
  const userCtx = await getUserContext(userId);
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 50) {
    throw new CommerceError('INVALID_QUANTITY', 'Quantity must be between 0 and 50', 400);
  }

  await prisma.$transaction(async (tx) => {
    const cart = await tx.cart.findUnique({
      where: { userId },
      include: { restaurant: true, items: { include: { dish: true } } },
    });
    if (!cart) {
      throw new CommerceError('CART_EMPTY', 'Cart is empty', 404);
    }

    const targetItem = cart.items.find(
      (i) => i.id === itemIdOrDishId || i.dishId === itemIdOrDishId,
    );
    if (!targetItem) {
      throw new CommerceError('CART_ITEM_NOT_FOUND', 'Cart item not found', 404);
    }

    if (quantity === 0) {
      await tx.cartItem.delete({ where: { id: targetItem.id } });
      const remaining = cart.items.filter((i) => i.id !== targetItem.id);
      if (remaining.length === 0) {
        await tx.cart.update({
          where: { id: cart.id },
          data: { restaurantId: null },
        });
      }
      return;
    }

    if (cart.restaurant && !cart.restaurant.isOpen) {
      throw new CommerceError('RESTAURANT_CLOSED', 'Restaurant is closed', 400);
    }

    if (userCtx.defaultBudgetPaise && !options?.allowBudgetOverride && cart.restaurant) {
      let projectedSubtotal = targetItem.dish.pricePaise * quantity;
      let maxPrep = targetItem.dish.prepMinutes;
      for (const item of cart.items) {
        if (item.id === targetItem.id) continue;
        projectedSubtotal += item.dish.pricePaise * item.quantity;
        maxPrep = Math.max(maxPrep, item.dish.prepMinutes);
      }
      const eta = calculateDeliveryEta({
        restaurantLat: cart.restaurant.lat,
        restaurantLng: cart.restaurant.lng,
        deliveryCity: userCtx.city,
        deliveryLat: userCtx.deliveryLat,
        deliveryLng: userCtx.deliveryLng,
        prepMinutes: maxPrep,
      });
      const budgetCheck = evaluateBudget({
        subtotalPaise: projectedSubtotal,
        deliveryFeePaise: eta.deliveryFeePaise,
        budgetPaise: userCtx.defaultBudgetPaise,
      });
      if (!budgetCheck.withinBudget) {
        throw new CommerceError(
          'BUDGET_EXCEEDED',
          budgetCheck.message ?? 'Budget exceeded',
          400,
        );
      }
    }

    await tx.cartItem.update({
      where: { id: targetItem.id },
      data: { quantity, unitPricePaise: targetItem.dish.pricePaise },
    });
  });

  return buildCartView(userCtx);
}

export async function removeCartItem(userId: string, itemIdOrDishId: string) {
  return updateCartItemQuantity(userId, itemIdOrDishId, 0);
}

export async function clearCart(userId: string) {
  const userCtx = await getUserContext(userId);
  await prisma.$transaction(async (tx) => {
    const cart = await tx.cart.findUnique({ where: { userId } });
    if (cart) {
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      await tx.cart.update({
        where: { id: cart.id },
        data: { restaurantId: null },
      });
    }
  });
  return buildCartView(userCtx);
}

function computeCartHash(params: {
  userId: string;
  restaurantId: string;
  deliveryAddress: string;
  totalPaise: number;
  items: Array<{ dishId: string; quantity: number; unitPricePaise: number }>;
}): string {
  const sortedItems = [...params.items]
    .sort((a, b) => a.dishId.localeCompare(b.dishId))
    .map((i) => `${i.dishId}:${i.quantity}:${i.unitPricePaise}`);
  const payload = JSON.stringify({
    userId: params.userId,
    restaurantId: params.restaurantId,
    deliveryAddress: params.deliveryAddress,
    totalPaise: params.totalPaise,
    items: sortedItems,
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export async function previewOrder(
  userId: string,
  rawInput: z.input<typeof PreviewOrderInputSchema> = {},
) {
  const input = PreviewOrderInputSchema.parse(rawInput);
  const userCtx = await getUserContext(userId);

  const cart = await prisma.cart.findUnique({
    where: { userId: userCtx.userId },
    include: {
      restaurant: true,
      items: {
        include: { dish: true },
        orderBy: { dishId: 'asc' },
      },
    },
  });

  if (!cart || cart.items.length === 0 || !cart.restaurant) {
    throw new CommerceError('CART_EMPTY', 'Cannot preview an empty cart', 400);
  }

  if (!cart.restaurant.isOpen) {
    throw new CommerceError(
      'RESTAURANT_CLOSED',
      `Restaurant "${cart.restaurant.name}" is closed and cannot accept orders.`,
      400,
    );
  }

  // Revalidate every item against user dietary and allergen guardrails
  for (const item of cart.items) {
    assertDishSafeForUser(
      {
        id: item.dish.id,
        name: item.dish.name,
        vegType: item.dish.vegType,
        jainFriendly: item.dish.jainFriendly,
        allergens: item.dish.allergens,
        allergenInfoKnown: item.dish.allergenInfoKnown,
        isAvailable: item.dish.isAvailable,
      },
      {
        diet: userCtx.diet,
        allergens: userCtx.allergens,
        defaultBudgetPaise: userCtx.defaultBudgetPaise,
      },
    );
  }

  const maxPrepMinutes = Math.max(...cart.items.map((i) => i.dish.prepMinutes));
  const eta = calculateDeliveryEta({
    restaurantLat: cart.restaurant.lat,
    restaurantLng: cart.restaurant.lng,
    deliveryCity: userCtx.city,
    deliveryLat: userCtx.deliveryLat,
    deliveryLng: userCtx.deliveryLng,
    prepMinutes: maxPrepMinutes,
  });

  const subtotalPaise = cart.items.reduce(
    (sum, item) => sum + item.dish.pricePaise * item.quantity,
    0,
  );
  const totalPaise = subtotalPaise + eta.deliveryFeePaise;

  const effectiveBudgetPaise =
    typeof input.maxBudgetRupees === 'number'
      ? rupeesToPaise(input.maxBudgetRupees)
      : userCtx.defaultBudgetPaise;

  const budgetCheck = evaluateBudget({
    subtotalPaise,
    deliveryFeePaise: eta.deliveryFeePaise,
    budgetPaise: effectiveBudgetPaise,
  });

  if (!budgetCheck.withinBudget && !input.allowBudgetOverride) {
    throw new CommerceError(
      'BUDGET_EXCEEDED',
      budgetCheck.message ?? 'Order exceeds budget',
      400,
      {
        subtotalRupees: paiseToRupees(subtotalPaise),
        deliveryFeeRupees: paiseToRupees(eta.deliveryFeePaise),
        totalRupees: paiseToRupees(totalPaise),
        budgetRupees: budgetCheck.budgetPaise
          ? paiseToRupees(budgetCheck.budgetPaise)
          : null,
        exceededByDeliveryFee: budgetCheck.exceededByDeliveryFee,
      },
    );
  }

  const requiresHighValueConfirmation =
    totalPaise > HIGH_VALUE_THRESHOLD_PAISE;
  const ttlSeconds = Number(
    process.env.CONFIRMATION_TTL_SECONDS ?? DEFAULT_CONFIRMATION_TTL_SECONDS,
  );
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
  const confirmationToken = `cnf_${crypto.randomBytes(24).toString('base64url')}`;

  const snapshotItems = cart.items.map((item) => ({
    id: item.id,
    dishId: item.dishId,
    dishName: item.dish.name,
    vegType: vegTypeToApiValue(item.dish.vegType),
    jainFriendly: item.dish.jainFriendly,
    spiceLevel: item.dish.spiceLevel,
    allergens: item.dish.allergens,
    quantity: item.quantity,
    unitPricePaise: item.dish.pricePaise,
    unitPriceRupees: paiseToRupees(item.dish.pricePaise),
    lineTotalRupees: paiseToRupees(item.dish.pricePaise * item.quantity),
    prepMinutes: item.dish.prepMinutes,
  }));

  const cartHash = computeCartHash({
    userId: userCtx.userId,
    restaurantId: cart.restaurant.id,
    deliveryAddress: userCtx.deliveryAddress,
    totalPaise,
    items: snapshotItems.map((i) => ({
      dishId: i.dishId,
      quantity: i.quantity,
      unitPricePaise: i.unitPricePaise,
    })),
  });

  await prisma.orderConfirmation.create({
    data: {
      confirmationToken,
      userId: userCtx.userId,
      restaurantId: cart.restaurant.id,
      cartSnapshot: snapshotItems,
      cartHash,
      subtotalPaise,
      deliveryFeePaise: eta.deliveryFeePaise,
      totalPaise,
      estimatedEtaMinutes: eta.estimatedEtaMinutes,
      requiresHighValueConfirmation,
      expiresAt,
    },
  });

  return {
    confirmationId: confirmationToken,
    expiresAt: expiresAt.toISOString(),
    restaurant: {
      id: cart.restaurant.id,
      name: cart.restaurant.name,
      city: cart.restaurant.city,
    },
    deliveryAddress: userCtx.deliveryAddress,
    items: snapshotItems.map(({ unitPricePaise: _u, ...rest }) => rest),
    subtotalRupees: paiseToRupees(subtotalPaise),
    deliveryFeeRupees: paiseToRupees(eta.deliveryFeePaise),
    totalRupees: paiseToRupees(totalPaise),
    estimatedEtaMinutes: eta.estimatedEtaMinutes,
    prepMinutes: eta.prepMinutes,
    travelMinutes: eta.travelMinutes,
    distanceKm: eta.distanceKm,
    requiresHighValueConfirmation,
    highValueMessage: requiresHighValueConfirmation
      ? `This order totals ₹${paiseToRupees(totalPaise)}, which exceeds ₹2,000. Explicit additional confirmation is required before placement.`
      : null,
    budgetWarning: budgetCheck.withinBudget ? null : budgetCheck.message ?? null,
  };
}

function formatOrderOutput(order: {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  deliveryAddress: string;
  subtotalPaise: number;
  deliveryFeePaise: number;
  totalPaise: number;
  estimatedEtaMinutes: number;
  placedAt: Date;
  restaurant: { id: string; name: string; city: string };
  items: Array<{
    dishId: string;
    dishName: string;
    quantity: number;
    unitPricePaise: number;
    lineTotalPaise: number;
  }>;
  statusHistory: Array<{
    status: OrderStatus;
    note: string | null;
    createdAt: Date;
  }>;
}) {
  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    restaurant: {
      id: order.restaurant.id,
      name: order.restaurant.name,
      city: order.restaurant.city,
    },
    deliveryAddress: order.deliveryAddress,
    items: order.items.map((item) => ({
      dishId: item.dishId,
      dishName: item.dishName,
      quantity: item.quantity,
      unitPriceRupees: paiseToRupees(item.unitPricePaise),
      lineTotalRupees: paiseToRupees(item.lineTotalPaise),
    })),
    subtotalRupees: paiseToRupees(order.subtotalPaise),
    deliveryFeeRupees: paiseToRupees(order.deliveryFeePaise),
    totalRupees: paiseToRupees(order.totalPaise),
    estimatedEtaMinutes: order.estimatedEtaMinutes,
    placedAt: order.placedAt.toISOString(),
    cancellable: CANCELLABLE_ORDER_STATUSES.has(order.status),
    statusHistory: order.statusHistory.map((h) => ({
      status: h.status,
      note: h.note,
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

export async function placeOrder(
  userId: string,
  rawInput: z.input<typeof PlaceOrderInputSchema>,
) {
  const input = PlaceOrderInputSchema.parse(rawInput);
  const userCtx = await getUserContext(userId);

  const createdOrder = await prisma.$transaction(async (tx) => {
    const confirmation = await tx.orderConfirmation.findUnique({
      where: { confirmationToken: input.confirmationId },
    });

    if (!confirmation) {
      throw new CommerceError(
        'INVALID_CONFIRMATION',
        'Invalid confirmationId. Call preview_order first to obtain a valid confirmationId.',
        400,
      );
    }

    if (confirmation.userId !== userCtx.userId) {
      throw new CommerceError(
        'FORBIDDEN_CONFIRMATION',
        'Confirmation ID does not belong to the authenticated user.',
        403,
      );
    }

    if (confirmation.usedAt !== null || confirmation.orderId !== null) {
      throw new CommerceError(
        'CONFIRMATION_ALREADY_USED',
        'This confirmationId has already been used. Run preview_order again for a new order.',
        409,
      );
    }

    if (confirmation.expiresAt.getTime() < Date.now()) {
      throw new CommerceError(
        'CONFIRMATION_EXPIRED',
        'This confirmationId has expired. Run preview_order again to generate a fresh confirmation.',
        400,
      );
    }

    if (
      confirmation.requiresHighValueConfirmation &&
      !input.confirmHighValueOrder
    ) {
      throw new CommerceError(
        'HIGH_VALUE_CONFIRMATION_REQUIRED',
        `Order total ₹${paiseToRupees(confirmation.totalPaise)} exceeds ₹2,000. Explicit high-value confirmation (confirmHighValueOrder=true) is required.`,
        400,
      );
    }

    const cart = await tx.cart.findUnique({
      where: { userId: userCtx.userId },
      include: {
        restaurant: true,
        items: { include: { dish: true }, orderBy: { dishId: 'asc' } },
      },
    });

    if (!cart || cart.items.length === 0 || !cart.restaurant) {
      throw new CommerceError(
        'CART_MODIFIED_AFTER_PREVIEW',
        'Cart is empty or was modified after preview_order. Please run preview_order again.',
        409,
      );
    }

    if (!cart.restaurant.isOpen) {
      throw new CommerceError(
        'RESTAURANT_CLOSED',
        `Restaurant "${cart.restaurant.name}" is closed and cannot accept orders.`,
        400,
      );
    }

    // Revalidate all items against user safety guardrails
    for (const item of cart.items) {
      assertDishSafeForUser(
        {
          id: item.dish.id,
          name: item.dish.name,
          vegType: item.dish.vegType,
          jainFriendly: item.dish.jainFriendly,
          allergens: item.dish.allergens,
          allergenInfoKnown: item.dish.allergenInfoKnown,
          isAvailable: item.dish.isAvailable,
        },
        {
          diet: userCtx.diet,
          allergens: userCtx.allergens,
          defaultBudgetPaise: userCtx.defaultBudgetPaise,
        },
      );
    }

    const maxPrepMinutes = Math.max(...cart.items.map((i) => i.dish.prepMinutes));
    const eta = calculateDeliveryEta({
      restaurantLat: cart.restaurant.lat,
      restaurantLng: cart.restaurant.lng,
      deliveryCity: userCtx.city,
      deliveryLat: userCtx.deliveryLat,
      deliveryLng: userCtx.deliveryLng,
      prepMinutes: maxPrepMinutes,
    });

    const subtotalPaise = cart.items.reduce(
      (sum, item) => sum + item.dish.pricePaise * item.quantity,
      0,
    );
    const totalPaise = subtotalPaise + eta.deliveryFeePaise;

    const currentHash = computeCartHash({
      userId: userCtx.userId,
      restaurantId: cart.restaurant.id,
      deliveryAddress: userCtx.deliveryAddress,
      totalPaise,
      items: cart.items.map((i) => ({
        dishId: i.dishId,
        quantity: i.quantity,
        unitPricePaise: i.dish.pricePaise,
      })),
    });

    if (
      currentHash !== confirmation.cartHash ||
      totalPaise !== confirmation.totalPaise
    ) {
      throw new CommerceError(
        'CART_MODIFIED_AFTER_PREVIEW',
        'Cart contents or delivery details changed after preview_order. Please call preview_order again.',
        409,
      );
    }

    // Atomic compare-and-set to prevent replay / concurrent double-spend
    const claimed = await tx.orderConfirmation.updateMany({
      where: {
        id: confirmation.id,
        usedAt: null,
        orderId: null,
      },
      data: {
        usedAt: new Date(),
      },
    });

    if (claimed.count !== 1) {
      throw new CommerceError(
        'CONFIRMATION_ALREADY_USED',
        'This confirmationId has already been consumed.',
        409,
      );
    }

    const orderNumber = `TWG-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;

    const order = await tx.order.create({
      data: {
        orderNumber,
        userId: userCtx.userId,
        restaurantId: cart.restaurant.id,
        addressId: userCtx.addressId,
        deliveryAddress: userCtx.deliveryAddress,
        deliveryCity: userCtx.city,
        deliveryLat: userCtx.deliveryLat,
        deliveryLng: userCtx.deliveryLng,
        status: 'PLACED',
        subtotalPaise,
        deliveryFeePaise: eta.deliveryFeePaise,
        totalPaise,
        estimatedEtaMinutes: eta.estimatedEtaMinutes,
        prepMinutes: eta.prepMinutes,
        travelMinutes: eta.travelMinutes,
        distanceKm: eta.distanceKm,
        items: {
          create: cart.items.map((item) => ({
            dishId: item.dishId,
            dishName: item.dish.name,
            quantity: item.quantity,
            unitPricePaise: item.dish.pricePaise,
            lineTotalPaise: item.dish.pricePaise * item.quantity,
          })),
        },
        statusHistory: {
          create: {
            status: 'PLACED',
            note: 'Order placed after user confirmation',
          },
        },
      },
      include: {
        restaurant: true,
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    await tx.orderConfirmation.update({
      where: { id: confirmation.id },
      data: { orderId: order.id },
    });

    // Clear cart after successful order creation
    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    await tx.cart.update({
      where: { id: cart.id },
      data: { restaurantId: null },
    });

    return order;
  });

  return formatOrderOutput(createdOrder);
}

export async function listOrders(userId: string) {
  const orders = await prisma.order.findMany({
    where: { userId },
    include: {
      restaurant: true,
      items: true,
      statusHistory: { orderBy: { createdAt: 'asc' } },
    },
    orderBy: { placedAt: 'desc' },
  });

  return orders.map(formatOrderOutput);
}

export async function trackOrder(userId: string, orderIdOrNumber: string) {
  const order = await prisma.order.findFirst({
    where: {
      OR: [{ id: orderIdOrNumber }, { orderNumber: orderIdOrNumber }],
    },
    include: {
      restaurant: true,
      items: true,
      statusHistory: { orderBy: { createdAt: 'asc' } },
    },
  });

  if (!order) {
    throw new CommerceError('ORDER_NOT_FOUND', `Order ${orderIdOrNumber} not found`, 404);
  }

  if (order.userId !== userId) {
    throw new CommerceError(
      'FORBIDDEN',
      'You are not authorized to access this order.',
      403,
    );
  }

  return formatOrderOutput(order);
}

export async function cancelOrder(
  userId: string,
  rawInput: z.input<typeof CancelOrderInputSchema>,
) {
  const input = CancelOrderInputSchema.parse(rawInput);

  const cancelled = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: {
        OR: [{ id: input.orderId }, { orderNumber: input.orderId }],
      },
    });

    if (!order) {
      throw new CommerceError('ORDER_NOT_FOUND', `Order ${input.orderId} not found`, 404);
    }

    if (order.userId !== userId) {
      throw new CommerceError(
        'FORBIDDEN',
        'You are not authorized to cancel this order.',
        403,
      );
    }

    if (!CANCELLABLE_ORDER_STATUSES.has(order.status)) {
      throw new CommerceError(
        'ORDER_NOT_CANCELLABLE',
        `Order ${order.orderNumber} is currently ${order.status} and can no longer be cancelled.`,
        400,
        { currentStatus: order.status },
      );
    }

    const reason = input.reason ?? 'Cancelled by user';
    const updated = await tx.order.update({
      where: { id: order.id },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancellationReason: reason,
        statusHistory: {
          create: {
            status: 'CANCELLED',
            note: reason,
          },
        },
      },
    });

    return updated;
  });

  return {
    orderId: cancelled.id,
    orderNumber: cancelled.orderNumber,
    status: cancelled.status,
    cancelledAt: (cancelled.cancelledAt ?? new Date()).toISOString(),
    reason: cancelled.cancellationReason,
  };
}

export async function advanceOrderStatus(
  orderIdOrNumber: string,
  targetStatus?: OrderStatus,
) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: {
        OR: [{ id: orderIdOrNumber }, { orderNumber: orderIdOrNumber }],
      },
      include: {
        restaurant: true,
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!order) {
      throw new CommerceError('ORDER_NOT_FOUND', `Order ${orderIdOrNumber} not found`, 404);
    }

    const allowedNext = ORDER_TRANSITIONS[order.status].filter(
      (s) => s !== 'CANCELLED',
    );
    const nextStatus = targetStatus ?? allowedNext[0];

    if (!nextStatus || !ORDER_TRANSITIONS[order.status].includes(nextStatus)) {
      throw new CommerceError(
        'INVALID_STATUS_TRANSITION',
        `Cannot transition order ${order.orderNumber} from ${order.status} to ${nextStatus ?? 'NONE'}`,
        400,
      );
    }

    const notes: Record<OrderStatus, string> = {
      PLACED: 'Order placed',
      ACCEPTED: 'Restaurant accepted your order',
      PREPARING: 'Kitchen started preparing your dishes',
      OUT_FOR_DELIVERY: 'Delivery partner picked up your order',
      DELIVERED: 'Order delivered. Enjoy your meal!',
      CANCELLED: 'Order cancelled',
    };

    const updated = await tx.order.update({
      where: { id: order.id },
      data: {
        status: nextStatus,
        statusHistory: {
          create: {
            status: nextStatus,
            note: notes[nextStatus],
          },
        },
      },
      include: {
        restaurant: true,
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    return formatOrderOutput(updated);
  });
}
