import type {
  CartData,
  ConversationSummary,
  DietValue,
  DishDetail,
  OrderData,
  OrderPreviewData,
  RestaurantSummary,
  UserProfileData,
} from './types';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL !== undefined
    ? process.env.NEXT_PUBLIC_API_URL
    : '';

export class ApiClientError extends Error {
  code: string;
  status: number;
  details?: Record<string, unknown>;

  constructor(
    message: string,
    code = 'API_ERROR',
    status = 400,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {},
): Promise<T> {
  const { token, headers, ...rest } = options;
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(headers ?? {}),
    },
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = body?.error;
    throw new ApiClientError(
      err?.message ?? `Request failed (${res.status})`,
      err?.code ?? 'API_ERROR',
      res.status,
      err?.details,
    );
  }
  return body as T;
}

export const api = {
  register(payload: {
    name: string;
    email: string;
    password: string;
    city: string;
    diet: DietValue;
    allergens: string[];
    budget?: number;
    addressLine?: string;
  }) {
    return apiFetch<{ token: string; user: UserProfileData }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string }) {
    return apiFetch<{ token: string; user: UserProfileData }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  createDemoToken(payload: {
    diet: DietValue;
    allergens: string[];
    city: string;
    budget?: number;
  }) {
    return apiFetch<{ token: string }>('/api/eval/token', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  me(token: string) {
    return apiFetch<{ user: UserProfileData }>('/api/auth/me', { token });
  },

  getProfile(token: string) {
    return apiFetch<UserProfileData>('/api/profile', { token });
  },

  updateProfile(
    token: string,
    payload: {
      name?: string;
      city?: string;
      diet?: DietValue;
      allergens?: string[];
      defaultBudget?: number | null;
      addressLine?: string;
    },
  ) {
    return apiFetch<UserProfileData>('/api/profile', {
      method: 'PUT',
      token,
      body: JSON.stringify(payload),
    });
  },

  searchRestaurants(
    params: Record<string, string | number | boolean | undefined>,
    token?: string | null,
  ) {
    const searchParams = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '' && v !== null) {
        searchParams.set(k, String(v));
      }
    }
    const qs = searchParams.toString();
    return apiFetch<{
      city: string;
      appliedDiet: DietValue;
      excludedAllergens: string[];
      totalFound: number;
      restaurants: RestaurantSummary[];
    }>(`/api/restaurants/search${qs ? `?${qs}` : ''}`, { token });
  },

  getRestaurantMenu(restaurantId: string, token?: string | null) {
    return apiFetch<{
      restaurant: {
        id: string;
        name: string;
        city: string;
        cuisine: string;
        description: string;
        rating: number;
        openHours: string;
        isOpen: boolean;
        estimatedEtaMinutes: number;
        deliveryFeeRupees: number;
      };
      dishes: DishDetail[];
    }>(`/api/restaurants/${restaurantId}/menu?includeUnsafe=true`, { token });
  },

  getCart(token: string) {
    return apiFetch<CartData>('/api/cart', { token });
  },

  addToCart(
    token: string,
    payload: {
      dishId: string;
      quantity?: number;
      mode?: 'increment' | 'set' | 'replace_cart';
      allowBudgetOverride?: boolean;
    },
  ) {
    return apiFetch<CartData>('/api/cart/items', {
      method: 'POST',
      token,
      body: JSON.stringify(payload),
    });
  },

  updateCartItem(
    token: string,
    itemId: string,
    quantity: number,
    allowBudgetOverride = false,
  ) {
    return apiFetch<CartData>(`/api/cart/items/${itemId}`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ quantity, allowBudgetOverride }),
    });
  },

  removeCartItem(token: string, itemId: string) {
    return apiFetch<CartData>(`/api/cart/items/${itemId}`, {
      method: 'DELETE',
      token,
    });
  },

  clearCart(token: string) {
    return apiFetch<CartData>('/api/cart', {
      method: 'DELETE',
      token,
    });
  },

  previewOrder(token: string, allowBudgetOverride = false) {
    return apiFetch<OrderPreviewData>('/api/orders/preview', {
      method: 'POST',
      token,
      body: JSON.stringify({ allowBudgetOverride }),
    });
  },

  placeOrder(
    token: string,
    payload: { confirmationId: string; confirmHighValueOrder?: boolean },
  ) {
    return apiFetch<OrderData>('/api/orders', {
      method: 'POST',
      token,
      body: JSON.stringify(payload),
    });
  },

  listOrders(token: string) {
    return apiFetch<{ orders: OrderData[] }>('/api/orders', { token });
  },

  getOrder(token: string, orderId: string) {
    return apiFetch<OrderData>(`/api/orders/${orderId}`, { token });
  },

  cancelOrder(token: string, orderId: string, reason?: string) {
    return apiFetch<{ orderId: string; status: string }>(`/api/orders/${orderId}/cancel`, {
      method: 'POST',
      token,
      body: JSON.stringify({ reason }),
    });
  },

  advanceOrder(token: string, orderId: string) {
    return apiFetch<OrderData>(`/api/orders/${orderId}/advance`, {
      method: 'POST',
      token,
    });
  },

  listConversations(token: string) {
    return apiFetch<{ conversations: ConversationSummary[] }>('/api/conversations', {
      token,
    });
  },

  getConversation(token: string, conversationId: string) {
    return apiFetch<{
      id: string;
      title: string;
      messages: Array<{
        id: string;
        role: 'user' | 'assistant';
        content: string;
        toolCalls: unknown[];
        createdAt: string;
      }>;
    }>(`/api/conversations/${conversationId}`, { token });
  },
};
