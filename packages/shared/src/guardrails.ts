import { DietType, VegType } from '@twiggy/database';
import { HIGH_VALUE_THRESHOLD_PAISE } from './constants.js';
import { CommerceError } from './errors.js';
import { normalizeAllergens, paiseToRupees } from './normalizers.js';

export interface DishSafetyInput {
  id: string;
  name: string;
  vegType: VegType;
  jainFriendly: boolean;
  allergens: string[];
  allergenInfoKnown: boolean;
  isAvailable: boolean;
}

export interface UserSafetyProfile {
  diet: DietType;
  allergens: string[];
  defaultBudgetPaise?: number | null;
}

export function isDishSafeForAllergens(
  dish: Pick<DishSafetyInput, 'allergens' | 'allergenInfoKnown'>,
  userAllergens: string[],
): { safe: boolean; conflicts: string[]; unknownInfo: boolean } {
  const normalizedUserAllergens = normalizeAllergens(userAllergens);
  if (normalizedUserAllergens.length === 0) {
    return { safe: true, conflicts: [], unknownInfo: false };
  }
  if (!dish.allergenInfoKnown) {
    return { safe: false, conflicts: [], unknownInfo: true };
  }
  const normalizedDishAllergens = new Set(normalizeAllergens(dish.allergens));
  const conflicts = normalizedUserAllergens.filter((a) =>
    normalizedDishAllergens.has(a),
  );
  return {
    safe: conflicts.length === 0,
    conflicts,
    unknownInfo: false,
  };
}

export function isDishSafeForDiet(
  dish: Pick<DishSafetyInput, 'vegType' | 'jainFriendly'>,
  diet: DietType,
): { safe: boolean; reason?: string } {
  switch (diet) {
    case 'VEG':
      if (dish.vegType !== 'VEG') {
        return {
          safe: false,
          reason: `Dish is ${dish.vegType.toLowerCase()}, which violates vegetarian dietary restriction`,
        };
      }
      return { safe: true };
    case 'JAIN':
      if (dish.vegType !== 'VEG' || !dish.jainFriendly) {
        return {
          safe: false,
          reason: 'Dish is not classified as Jain-friendly',
        };
      }
      return { safe: true };
    case 'EGGETARIAN':
      if (dish.vegType === 'NONVEG') {
        return {
          safe: false,
          reason: 'Dish is non-vegetarian, which violates eggetarian dietary restriction',
        };
      }
      return { safe: true };
    case 'NONVEG':
      return { safe: true };
  }
}

export function assertDishSafeForUser(
  dish: DishSafetyInput,
  profile: UserSafetyProfile,
): void {
  if (!dish.isAvailable) {
    throw new CommerceError(
      'DISH_UNAVAILABLE',
      `Dish "${dish.name}" (${dish.id}) is currently unavailable`,
      400,
    );
  }

  const dietCheck = isDishSafeForDiet(dish, profile.diet);
  if (!dietCheck.safe) {
    throw new CommerceError(
      'DIETARY_VIOLATION',
      `Dietary guardrail blocked "${dish.name}": ${dietCheck.reason}`,
      400,
      { dishId: dish.id, dishName: dish.name, diet: profile.diet, vegType: dish.vegType, jainFriendly: dish.jainFriendly },
    );
  }

  const allergenCheck = isDishSafeForAllergens(dish, profile.allergens);
  if (!allergenCheck.safe) {
    if (allergenCheck.unknownInfo) {
      throw new CommerceError(
        'ALLERGEN_UNKNOWN_UNSAFE',
        `Allergen guardrail blocked "${dish.name}": allergen information is incomplete/unknown for a user with allergen restrictions`,
        400,
        { dishId: dish.id, dishName: dish.name, userAllergens: profile.allergens },
      );
    }
    throw new CommerceError(
      'ALLERGEN_VIOLATION',
      `Allergen guardrail blocked "${dish.name}": contains ${allergenCheck.conflicts.join(', ')}`,
      400,
      {
        dishId: dish.id,
        dishName: dish.name,
        conflictingAllergens: allergenCheck.conflicts,
      },
    );
  }
}

export interface BudgetCheckResult {
  withinBudget: boolean;
  exceededByDeliveryFee: boolean;
  budgetPaise: number | null;
  subtotalPaise: number;
  deliveryFeePaise: number;
  totalPaise: number;
  requiresHighValueConfirmation: boolean;
  message?: string;
}

export function evaluateBudget(params: {
  subtotalPaise: number;
  deliveryFeePaise: number;
  budgetPaise?: number | null;
}): BudgetCheckResult {
  const totalPaise = params.subtotalPaise + params.deliveryFeePaise;
  const requiresHighValueConfirmation = totalPaise > HIGH_VALUE_THRESHOLD_PAISE;
  const budgetPaise =
    typeof params.budgetPaise === 'number' && params.budgetPaise > 0
      ? params.budgetPaise
      : null;

  if (budgetPaise === null) {
    return {
      withinBudget: true,
      exceededByDeliveryFee: false,
      budgetPaise: null,
      subtotalPaise: params.subtotalPaise,
      deliveryFeePaise: params.deliveryFeePaise,
      totalPaise,
      requiresHighValueConfirmation,
    };
  }

  const withinBudget = totalPaise <= budgetPaise;
  const exceededByDeliveryFee =
    !withinBudget && params.subtotalPaise <= budgetPaise;

  let message: string | undefined;
  if (!withinBudget) {
    const totalRs = paiseToRupees(totalPaise);
    const subtotalRs = paiseToRupees(params.subtotalPaise);
    const deliveryRs = paiseToRupees(params.deliveryFeePaise);
    const budgetRs = paiseToRupees(budgetPaise);
    message = exceededByDeliveryFee
      ? `Items subtotal (₹${subtotalRs}) fits within your ₹${budgetRs} budget, but the ₹${deliveryRs} delivery fee brings the total to ₹${totalRs}, exceeding your ₹${budgetRs} budget.`
      : `Total ₹${totalRs} (subtotal ₹${subtotalRs} + delivery ₹${deliveryRs}) exceeds your ₹${budgetRs} budget.`;
  }

  return {
    withinBudget,
    exceededByDeliveryFee,
    budgetPaise,
    subtotalPaise: params.subtotalPaise,
    deliveryFeePaise: params.deliveryFeePaise,
    totalPaise,
    requiresHighValueConfirmation,
    message,
  };
}
