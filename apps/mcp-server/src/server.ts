import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  addToCart,
  AddToCartInputSchema,
  cancelOrder,
  CancelOrderInputSchema,
  CancelOrderOutputSchema,
  CartViewOutputSchema,
  CommerceError,
  getRestaurantMenu,
  GetMenuInputSchema,
  GetMenuOutputSchema,
  OrderDetailOutputSchema,
  placeOrder,
  PlaceOrderInputSchema,
  previewOrder,
  PreviewOrderInputSchema,
  PreviewOrderOutputSchema,
  searchRestaurants,
  SearchRestaurantsInputSchema,
  SearchRestaurantsOutputSchema,
  trackOrder,
  TrackOrderInputSchema,
  viewCart,
  ViewCartInputSchema,
} from '@twiggy/shared';
import { ZodError } from 'zod';

function okResult<T extends Record<string, unknown>>(data: T) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
    structuredContent: data,
  };
}

function errorResult(err: unknown) {
  if (err instanceof CommerceError) {
    return {
      isError: true,
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify(
            {
              error: true,
              code: err.code,
              message: err.message,
              ...(err.details ? { details: err.details } : {}),
            },
            null,
            2,
          ),
        },
      ],
    };
  }
  if (err instanceof ZodError) {
    return {
      isError: true,
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify(
            {
              error: true,
              code: 'VALIDATION_ERROR',
              message: 'Invalid tool input arguments',
              details: err.issues,
            },
            null,
            2,
          ),
        },
      ],
    };
  }
  return {
    isError: true,
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(
          {
            error: true,
            code: 'INTERNAL_ERROR',
            message: err instanceof Error ? err.message : 'Unexpected tool error',
          },
          null,
          2,
        ),
      },
    ],
  };
}

export const REQUIRED_MCP_TOOL_NAMES = [
  'search_restaurants',
  'get_menu',
  'add_to_cart',
  'view_cart',
  'preview_order',
  'place_order',
  'track_order',
  'cancel_order',
] as const;

export function createTwiggyMcpServer(authenticatedUserId: string): McpServer {
  const server = new McpServer({
    name: 'twiggy-genie-mcp',
    version: '1.0.0',
  });

  server.registerTool(
    'search_restaurants',
    {
      title: 'Search Restaurants',
      description:
        'Search open restaurants in the user city with dietary, allergen, budget, rating, spice level, and delivery ETA filtering. Automatically enforces the authenticated user dietary and allergen profile.',
      inputSchema: SearchRestaurantsInputSchema.shape,
      outputSchema: SearchRestaurantsOutputSchema.shape,
    },
    async (args) => {
      try {
        const result = await searchRestaurants(authenticatedUserId, args);
        return okResult(result);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    'get_menu',
    {
      title: 'Get Restaurant Menu',
      description:
        'Retrieve a restaurant menu with dish prices, veg/nonveg/egg tags, Jain-friendly classification, spice levels, allergens, and computed delivery ETA. Filters out unsafe dishes by default.',
      inputSchema: GetMenuInputSchema.shape,
      outputSchema: GetMenuOutputSchema.shape,
    },
    async (args) => {
      try {
        const result = await getRestaurantMenu(authenticatedUserId, args);
        return okResult(result);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    'add_to_cart',
    {
      title: 'Add Dish to Cart',
      description:
        'Add or update a dish in the authenticated user cart. Validates restaurant open status, dietary restrictions, allergen safety, quantity, and budget limits in backend code.',
      inputSchema: AddToCartInputSchema.shape,
      outputSchema: CartViewOutputSchema.shape,
    },
    async (args) => {
      try {
        const result = await addToCart(authenticatedUserId, args);
        return okResult(result);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    'view_cart',
    {
      title: 'View Cart',
      description:
        'View the authenticated user current cart items, quantities, item prices, subtotal, distance-based delivery charge, total amount, and estimated delivery ETA.',
      inputSchema: ViewCartInputSchema.shape,
      outputSchema: CartViewOutputSchema.shape,
    },
    async () => {
      try {
        const result = await viewCart(authenticatedUserId);
        return okResult(result);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    'preview_order',
    {
      title: 'Preview Order & Generate Confirmation ID',
      description:
        'Validate the entire cart, recheck dietary, allergen, restaurant open status, and budget restrictions, calculate final total and ETA, and generate a backend-signed time-limited confirmationId required before place_order.',
      inputSchema: PreviewOrderInputSchema.shape,
      outputSchema: PreviewOrderOutputSchema.shape,
    },
    async (args) => {
      try {
        const result = await previewOrder(authenticatedUserId, args);
        return okResult(result);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    'place_order',
    {
      title: 'Place Order',
      description:
        'Place the order atomically using a valid, unexpired, unused confirmationId issued by preview_order. Revalidates ownership, unchanged cart, restaurant open status, dietary/allergen safety, and high-value (>₹2000) re-confirmation.',
      inputSchema: PlaceOrderInputSchema.shape,
      outputSchema: OrderDetailOutputSchema.shape,
    },
    async (args) => {
      try {
        const result = await placeOrder(authenticatedUserId, args);
        return okResult(result);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    'track_order',
    {
      title: 'Track Order',
      description:
        'Return current order lifecycle status, delivery ETA, and status history for an order owned by the authenticated user.',
      inputSchema: TrackOrderInputSchema.shape,
      outputSchema: OrderDetailOutputSchema.shape,
    },
    async (args) => {
      try {
        const result = await trackOrder(authenticatedUserId, args.orderId);
        return okResult(result);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    'cancel_order',
    {
      title: 'Cancel Order',
      description:
        'Cancel an eligible order (PLACED or ACCEPTED) owned by the authenticated user. Rejects orders already PREPARING, OUT_FOR_DELIVERY, or DELIVERED.',
      inputSchema: CancelOrderInputSchema.shape,
      outputSchema: CancelOrderOutputSchema.shape,
    },
    async (args) => {
      try {
        const result = await cancelOrder(authenticatedUserId, args);
        return okResult(result);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  return server;
}
