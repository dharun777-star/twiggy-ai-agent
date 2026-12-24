import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { prisma } from '@twiggy/database';
import { signAccessToken } from '@twiggy/shared';
import { createMcpApp } from '../src/app.js';
import { REQUIRED_MCP_TOOL_NAMES } from '../src/server.js';
import type { Server } from 'node:http';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

let mcpHttpServer: Server;
let mcpUrl: string;
let userAToken: string;
let userAId: string;
let userBToken: string;
let userBId: string;

async function createTestUser(params: {
  email: string;
  diet: 'VEG' | 'JAIN' | 'EGGETARIAN' | 'NONVEG';
  allergens: string[];
  city: string;
  budgetPaise?: number;
}) {
  const user = await prisma.user.create({
    data: {
      email: params.email,
      passwordHash: 'test-hash',
      name: 'MCP Test User',
      isEvalUser: true,
      profile: {
        create: {
          diet: params.diet,
          allergens: params.allergens,
          city: params.city,
          defaultBudgetPaise: params.budgetPaise ?? null,
        },
      },
      addresses: {
        create: {
          label: 'Home',
          addressLine: 'Test Address',
          city: params.city,
          lat: 12.9716,
          lng: 77.5946,
          isDefault: true,
        },
      },
    },
  });
  const token = await signAccessToken({
    userId: user.id,
    email: user.email,
    isEvalUser: true,
  });
  return { userId: user.id, token };
}

async function connectMcpClient(token: string) {
  const client = new Client(
    { name: 'vitest-mcp-client', version: '1.0.0' },
    { capabilities: {} },
  );
  const transport = new StreamableHTTPClientTransport(new URL(mcpUrl), {
    requestInit: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });
  await client.connect(transport);
  return { client, transport };
}

function parseResult(res: Awaited<ReturnType<Client['callTool']>>) {
  if (res.structuredContent) {
    return res.structuredContent as Record<string, unknown>;
  }
  const textPart = (res.content as Array<{ type: string; text?: string }>).find(
    (c) => c.type === 'text',
  );
  return JSON.parse(textPart?.text ?? '{}') as Record<string, unknown>;
}

describe('Twiggy MCP Server (Streamable HTTP)', () => {
  beforeAll(async () => {
    const app = createMcpApp();
    mcpHttpServer = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = mcpHttpServer.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to get MCP test server address');
    }
    mcpUrl = `http://127.0.0.1:${addr.port}/mcp`;

    const suffix = Date.now();
    const uA = await createTestUser({
      email: `mcp-a-${suffix}@test.local`,
      diet: 'VEG',
      allergens: ['peanut'],
      city: 'Bengaluru',
      budgetPaise: 100000,
    });
    userAId = uA.userId;
    userAToken = uA.token;

    const uB = await createTestUser({
      email: `mcp-b-${suffix}@test.local`,
      diet: 'NONVEG',
      allergens: [],
      city: 'Bengaluru',
      budgetPaise: 100000,
    });
    userBId = uB.userId;
    userBToken = uB.token;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [userAId, userBId] } } });
    await new Promise<void>((resolve) => mcpHttpServer.close(() => resolve()));
    await prisma.$disconnect();
  });

  it('rejects missing or invalid bearer tokens with 401', async () => {
    const res1 = await request(mcpHttpServer)
      .post('/mcp')
      .send({ jsonrpc: '2.0', method: 'tools/list', id: 1 });
    expect(res1.status).toBe(401);

    const res2 = await request(mcpHttpServer)
      .post('/mcp')
      .set('Authorization', 'Bearer invalid.jwt.token')
      .send({ jsonrpc: '2.0', method: 'tools/list', id: 2 });
    expect(res2.status).toBe(401);
  });

  it('exposes exactly the 8 required MCP tools with input and output schemas', async () => {
    const { client, transport } = await connectMcpClient(userAToken);
    try {
      const listed = await client.listTools();
      const names = listed.tools.map((t) => t.name).sort();
      expect(names).toEqual([...REQUIRED_MCP_TOOL_NAMES].sort());
      for (const tool of listed.tools) {
        expect(tool.description).toBeTruthy();
        expect(tool.inputSchema).toBeDefined();
        expect(tool.outputSchema).toBeDefined();
      }
    } finally {
      await transport.close();
    }
  });

  it('validates tool inputs and enforces guardrails, confirmation lifecycle, user isolation, and cancellation', async () => {
    const { client: clientA, transport: transportA } = await connectMcpClient(userAToken);
    const { client: clientB, transport: transportB } = await connectMcpClient(userBToken);

    try {
      // 1. search_restaurants
      const searchRes = await clientA.callTool({
        name: 'search_restaurants',
        arguments: { city: 'Bangalore', limit: 5 },
      });
      expect(searchRes.isError).toBeFalsy();
      const searchData = parseResult(searchRes);
      expect(searchData.city).toBe('Bengaluru');
      expect((searchData.restaurants as unknown[]).length).toBeGreaterThan(0);

      // 2. get_menu on R001 filters out nonveg (D0002) and peanut (D0010) for userA
      const menuRes = await clientA.callTool({
        name: 'get_menu',
        arguments: { restaurantId: 'R001' },
      });
      expect(menuRes.isError).toBeFalsy();
      const menuData = parseResult(menuRes);
      const dishIds = (menuData.dishes as Array<{ id: string }>).map((d) => d.id);
      expect(dishIds).toContain('D0001');
      expect(dishIds).not.toContain('D0002'); // nonveg
      expect(dishIds).not.toContain('D0010'); // peanut

      // 3. Invalid input rejected by MCP schema validation
      const invalidAdd = await clientA.callTool({
        name: 'add_to_cart',
        arguments: { dishId: 'D0001', quantity: -3 },
      });
      expect(invalidAdd.isError).toBe(true);

      // 4. Unsafe dish add rejected (D0010 contains peanut)
      const peanutAdd = await clientA.callTool({
        name: 'add_to_cart',
        arguments: { dishId: 'D0010', quantity: 1 },
      });
      expect(peanutAdd.isError).toBe(true);
      expect(parseResult(peanutAdd).code).toBe('ALLERGEN_VIOLATION');

      // 5. Add safe dish D0001 and view_cart
      const addOk = await clientA.callTool({
        name: 'add_to_cart',
        arguments: { dishId: 'D0001', quantity: 1 },
      });
      expect(addOk.isError).toBeFalsy();

      const cartRes = await clientA.callTool({
        name: 'view_cart',
        arguments: {},
      });
      expect(cartRes.isError).toBeFalsy();
      const cartData = parseResult(cartRes);
      expect(cartData.itemCount).toBe(1);
      expect(cartData.subtotalRupees).toBe(343);

      // User B's cart must be completely isolated and empty
      const cartB = parseResult(
        await clientB.callTool({ name: 'view_cart', arguments: {} }),
      );
      expect(cartB.itemCount).toBe(0);

      // 6. preview_order generates backend confirmationId
      const previewRes = await clientA.callTool({
        name: 'preview_order',
        arguments: {},
      });
      expect(previewRes.isError).toBeFalsy();
      const previewData = parseResult(previewRes);
      const confirmationId = String(previewData.confirmationId);
      expect(confirmationId.startsWith('cnf_')).toBe(true);

      // 7. User B cannot hijack User A's confirmationId
      const hijackPlace = await clientB.callTool({
        name: 'place_order',
        arguments: { confirmationId },
      });
      expect(hijackPlace.isError).toBe(true);
      expect(parseResult(hijackPlace).code).toBe('FORBIDDEN_CONFIRMATION');

      // 8. LLM-fabricated confirmationId rejected
      const fakePlace = await clientA.callTool({
        name: 'place_order',
        arguments: { confirmationId: 'cnf_llm_fabricated_123' },
      });
      expect(fakePlace.isError).toBe(true);
      expect(parseResult(fakePlace).code).toBe('INVALID_CONFIRMATION');

      // 9. Valid place_order succeeds
      const placeRes = await clientA.callTool({
        name: 'place_order',
        arguments: { confirmationId },
      });
      expect(placeRes.isError).toBeFalsy();
      const orderData = parseResult(placeRes);
      const orderId = String(orderData.orderId);
      expect(orderData.status).toBe('PLACED');

      // 10. Reused confirmationId rejected
      const replayPlace = await clientA.callTool({
        name: 'place_order',
        arguments: { confirmationId },
      });
      expect(replayPlace.isError).toBe(true);
      expect(parseResult(replayPlace).code).toBe('CONFIRMATION_ALREADY_USED');

      // 11. Expired confirmationId rejected
      const expConfirm = await prisma.orderConfirmation.create({
        data: {
          confirmationToken: `cnf_expired_${Date.now()}`,
          userId: userAId,
          restaurantId: 'R001',
          cartSnapshot: [],
          cartHash: 'expired',
          subtotalPaise: 10000,
          deliveryFeePaise: 2000,
          totalPaise: 12000,
          estimatedEtaMinutes: 20,
          expiresAt: new Date(Date.now() - 60_000),
        },
      });
      const expiredRes = await clientA.callTool({
        name: 'place_order',
        arguments: { confirmationId: expConfirm.confirmationToken },
      });
      expect(expiredRes.isError).toBe(true);
      expect(parseResult(expiredRes).code).toBe('CONFIRMATION_EXPIRED');

      // 12. User B cannot track or cancel User A's order
      const trackB = await clientB.callTool({
        name: 'track_order',
        arguments: { orderId },
      });
      expect(trackB.isError).toBe(true);
      expect(parseResult(trackB).code).toBe('FORBIDDEN');

      // 13. User A tracks and cancels eligible order
      const trackA = parseResult(
        await clientA.callTool({ name: 'track_order', arguments: { orderId } }),
      );
      expect(trackA.status).toBe('PLACED');

      const cancelA = parseResult(
        await clientA.callTool({
          name: 'cancel_order',
          arguments: { orderId, reason: 'Changed my mind' },
        }),
      );
      expect(cancelA.status).toBe('CANCELLED');
    } finally {
      await transportA.close();
      await transportB.close();
    }
  });
});
