export type DietValue = 'veg' | 'nonveg' | 'jain' | 'eggetarian';
export type VegTypeValue = 'veg' | 'egg' | 'nonveg';
export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface UserProfileData {
  id: string;
  name: string;
  email: string;
  diet: DietValue;
  allergens: string[];
  city: string;
  defaultBudgetRupees: number | null;
  deliveryAddress: string;
  deliveryLat?: number;
  deliveryLng?: number;
}

export interface RestaurantSummary {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  rating: number;
  openHours: string;
  isOpen: boolean;
  priceBand: number;
  estimatedEtaMinutes: number;
  distanceKm: number;
  deliveryFeeRupees: number;
  matchingSafeDishesCount: number;
  sampleSafeDishes: Array<{
    id: string;
    name: string;
    priceRupees: number;
    spiceLevel: number;
    vegType: VegTypeValue;
    jainFriendly: boolean;
    prepMinutes: number;
  }>;
}

export interface DishDetail {
  id: string;
  restaurantId: string;
  name: string;
  vegType: VegTypeValue;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  priceRupees: number;
  prepMinutes: number;
  estimatedEtaMinutes: number;
  rating: number;
  isSafeForUser: boolean;
  safetyWarning: string | null;
}

export interface CartItemData {
  id: string;
  dishId: string;
  dishName: string;
  vegType: VegTypeValue;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  quantity: number;
  unitPriceRupees: number;
  lineTotalRupees: number;
  prepMinutes: number;
}

export interface CartData {
  cartId: string | null;
  restaurant: {
    id: string;
    name: string;
    city: string;
    isOpen: boolean;
  } | null;
  items: CartItemData[];
  itemCount: number;
  subtotalRupees: number;
  deliveryFeeRupees: number;
  totalRupees: number;
  estimatedEtaMinutes: number | null;
  distanceKm: number | null;
  budgetWarning: string | null;
}

export interface OrderPreviewData {
  confirmationId: string;
  expiresAt: string;
  restaurant: { id: string; name: string; city: string };
  deliveryAddress: string;
  items: CartItemData[];
  subtotalRupees: number;
  deliveryFeeRupees: number;
  totalRupees: number;
  estimatedEtaMinutes: number;
  prepMinutes: number;
  travelMinutes: number;
  distanceKm: number;
  requiresHighValueConfirmation: boolean;
  highValueMessage: string | null;
  budgetWarning: string | null;
}

export interface OrderData {
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  restaurant: { id: string; name: string; city: string };
  deliveryAddress: string;
  items: Array<{
    dishId: string;
    dishName: string;
    quantity: number;
    unitPriceRupees: number;
    lineTotalRupees: number;
  }>;
  subtotalRupees: number;
  deliveryFeeRupees: number;
  totalRupees: number;
  estimatedEtaMinutes: number;
  placedAt: string;
  cancellable: boolean;
  statusHistory: Array<{
    status: OrderStatus;
    note: string | null;
    createdAt: string;
  }>;
}

export interface ToolTraceData {
  id: string;
  name: string;
  label: string;
  args: Record<string, unknown>;
  ok: boolean;
  summary: string;
  result?: Record<string, unknown>;
  status?: 'running' | 'done';
}

export interface ChatMessageData {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolCalls?: ToolTraceData[];
  preview?: OrderPreviewData | null;
  order?: OrderData | null;
  createdAt: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  lastMessage: string | null;
}
