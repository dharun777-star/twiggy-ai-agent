import { z } from 'zod';

export const DietInputSchema = z.enum(['veg', 'nonveg', 'jain', 'eggetarian']);
export const VegTypeApiSchema = z.enum(['veg', 'egg', 'nonveg']);
export const OrderStatusApiSchema = z.enum([
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
]);

export const EvalTokenRequestSchema = z.object({
  diet: DietInputSchema,
  allergens: z.array(z.string().min(1)).default([]),
  city: z.string().min(1),
  budget: z.number().positive().optional(),
});

export const RegisterRequestSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6).max(128),
  city: z.string().min(1).default('Bengaluru'),
  diet: DietInputSchema.default('veg'),
  allergens: z.array(z.string()).default([]),
  budget: z.number().positive().optional(),
  addressLine: z.string().min(3).max(250).optional(),
});

export const LoginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const UpdateProfileRequestSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  city: z.string().min(1).optional(),
  diet: DietInputSchema.optional(),
  allergens: z.array(z.string()).optional(),
  defaultBudget: z.number().positive().nullable().optional(),
  addressLine: z.string().min(3).max(250).optional(),
  lat: z.number().finite().nullable().optional(),
  lng: z.number().finite().nullable().optional(),
});

// --- MCP Tool Input & Output Schemas ---

export const SearchRestaurantsInputSchema = z.object({
  city: z.string().optional().describe('City name (e.g. Bengaluru, Mumbai, Delhi, Hyderabad, Pune, Chennai)'),
  query: z.string().optional().describe('Free-text search over restaurant name, cuisine, or dish names'),
  cuisine: z.string().optional().describe('Cuisine filter (e.g. South Indian, North Indian, Chinese, Biryani, Street Food, Healthy, Desserts, Seafood)'),
  maxPrice: z.number().positive().optional().describe('Maximum dish price in rupees'),
  minRating: z.number().min(0).max(5).optional().describe('Minimum restaurant rating (0-5)'),
  spiceLevel: z.number().int().min(0).max(5).optional().describe('Minimum or exact spice level preference (0-5)'),
  maxEtaMinutes: z.number().int().positive().optional().describe('Maximum acceptable delivery ETA in minutes'),
  includeClosed: z.boolean().optional().default(false).describe('Whether to include currently closed restaurants in results'),
  limit: z.number().int().min(1).max(30).optional().default(10).describe('Max restaurants to return'),
});

export const RestaurantSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  city: z.string(),
  cuisine: z.string(),
  description: z.string(),
  rating: z.number(),
  openHours: z.string(),
  isOpen: z.boolean(),
  priceBand: z.number(),
  estimatedEtaMinutes: z.number(),
  distanceKm: z.number(),
  deliveryFeeRupees: z.number(),
  matchingSafeDishesCount: z.number(),
  sampleSafeDishes: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      priceRupees: z.number(),
      spiceLevel: z.number(),
      vegType: VegTypeApiSchema,
      jainFriendly: z.boolean(),
      prepMinutes: z.number(),
    }),
  ),
});

export const SearchRestaurantsOutputSchema = z.object({
  city: z.string(),
  appliedDiet: DietInputSchema,
  excludedAllergens: z.array(z.string()),
  totalFound: z.number(),
  restaurants: z.array(RestaurantSummarySchema),
});

export const GetMenuInputSchema = z.object({
  restaurantId: z.string().min(1).describe('Restaurant ID (e.g. R001)'),
  includeUnsafe: z.boolean().optional().default(false).describe('Whether to include dishes incompatible with the user profile (marked unsafe)'),
  maxPrice: z.number().positive().optional().describe('Optional maximum dish price in rupees'),
  minSpiceLevel: z.number().int().min(0).max(5).optional(),
  maxSpiceLevel: z.number().int().min(0).max(5).optional(),
});

export const DishDetailSchema = z.object({
  id: z.string(),
  restaurantId: z.string(),
  name: z.string(),
  vegType: VegTypeApiSchema,
  jainFriendly: z.boolean(),
  spiceLevel: z.number(),
  allergens: z.array(z.string()),
  priceRupees: z.number(),
  prepMinutes: z.number(),
  estimatedEtaMinutes: z.number(),
  rating: z.number(),
  isSafeForUser: z.boolean(),
  safetyWarning: z.string().nullable(),
});

export const GetMenuOutputSchema = z.object({
  restaurant: z.object({
    id: z.string(),
    name: z.string(),
    city: z.string(),
    cuisine: z.string(),
    description: z.string(),
    rating: z.number(),
    openHours: z.string(),
    isOpen: z.boolean(),
    estimatedEtaMinutes: z.number(),
    deliveryFeeRupees: z.number(),
  }),
  dishes: z.array(DishDetailSchema),
});

export const AddToCartInputSchema = z.object({
  dishId: z.string().min(1).describe('Dish ID to add (e.g. D0001)'),
  quantity: z.number().int().min(1).max(50).default(1).describe('Quantity to add or set'),
  mode: z.enum(['increment', 'set', 'replace_cart']).optional().default('increment').describe('increment adds to existing quantity; set updates exact quantity; replace_cart clears cart first if switching restaurants'),
  maxBudgetRupees: z.number().positive().optional().describe('Optional explicit budget limit from the current user message'),
  allowBudgetOverride: z.boolean().optional().default(false).describe('Only true if user explicitly confirmed exceeding their saved default budget'),
});

export const CartItemDtoSchema = z.object({
  id: z.string(),
  dishId: z.string(),
  dishName: z.string(),
  vegType: VegTypeApiSchema,
  jainFriendly: z.boolean(),
  spiceLevel: z.number(),
  allergens: z.array(z.string()),
  quantity: z.number(),
  unitPriceRupees: z.number(),
  lineTotalRupees: z.number(),
  prepMinutes: z.number(),
});

export const CartViewOutputSchema = z.object({
  cartId: z.string().nullable(),
  restaurant: z
    .object({
      id: z.string(),
      name: z.string(),
      city: z.string(),
      isOpen: z.boolean(),
    })
    .nullable(),
  items: z.array(CartItemDtoSchema),
  itemCount: z.number(),
  subtotalRupees: z.number(),
  deliveryFeeRupees: z.number(),
  totalRupees: z.number(),
  estimatedEtaMinutes: z.number().nullable(),
  distanceKm: z.number().nullable(),
  budgetWarning: z.string().nullable(),
});

export const ViewCartInputSchema = z.object({});

export const PreviewOrderInputSchema = z.object({
  maxBudgetRupees: z.number().positive().optional().describe('Optional request-specific budget in rupees'),
  allowBudgetOverride: z.boolean().optional().default(false).describe('Set true only when user explicitly requested items exceeding saved default budget'),
});

export const PreviewOrderOutputSchema = z.object({
  confirmationId: z.string(),
  expiresAt: z.string(),
  restaurant: z.object({
    id: z.string(),
    name: z.string(),
    city: z.string(),
  }),
  deliveryAddress: z.string(),
  items: z.array(CartItemDtoSchema),
  subtotalRupees: z.number(),
  deliveryFeeRupees: z.number(),
  totalRupees: z.number(),
  estimatedEtaMinutes: z.number(),
  prepMinutes: z.number(),
  travelMinutes: z.number(),
  distanceKm: z.number(),
  requiresHighValueConfirmation: z.boolean(),
  highValueMessage: z.string().nullable(),
  budgetWarning: z.string().nullable(),
});

export const PlaceOrderInputSchema = z.object({
  confirmationId: z.string().min(1).describe('Backend-issued confirmationId returned by preview_order'),
  confirmHighValueOrder: z.boolean().optional().default(false).describe('Must be true when total exceeds ₹2,000 and the user explicitly re-confirmed'),
});

export const OrderStatusHistoryDtoSchema = z.object({
  status: OrderStatusApiSchema,
  note: z.string().nullable(),
  createdAt: z.string(),
});

export const OrderDetailOutputSchema = z.object({
  orderId: z.string(),
  orderNumber: z.string(),
  status: OrderStatusApiSchema,
  restaurant: z.object({
    id: z.string(),
    name: z.string(),
    city: z.string(),
  }),
  deliveryAddress: z.string(),
  items: z.array(
    z.object({
      dishId: z.string(),
      dishName: z.string(),
      quantity: z.number(),
      unitPriceRupees: z.number(),
      lineTotalRupees: z.number(),
    }),
  ),
  subtotalRupees: z.number(),
  deliveryFeeRupees: z.number(),
  totalRupees: z.number(),
  estimatedEtaMinutes: z.number(),
  placedAt: z.string(),
  cancellable: z.boolean(),
  statusHistory: z.array(OrderStatusHistoryDtoSchema),
});

export const TrackOrderInputSchema = z.object({
  orderId: z.string().min(1).describe('Order ID or order number (e.g. TWG-...)'),
});

export const CancelOrderInputSchema = z.object({
  orderId: z.string().min(1).describe('Order ID or order number to cancel'),
  reason: z.string().max(250).optional().describe('Optional cancellation reason'),
});

export const CancelOrderOutputSchema = z.object({
  orderId: z.string(),
  orderNumber: z.string(),
  status: OrderStatusApiSchema,
  cancelledAt: z.string(),
  reason: z.string().nullable(),
});
