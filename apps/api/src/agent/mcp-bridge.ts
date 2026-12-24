import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createTwiggyMcpServer } from '@twiggy/mcp-server';
import { ToolDefinition } from './llm-provider.js';

export interface McpToolSession {
  listTools(): Promise<ToolDefinition[]>;
  callTool(
    name: string,
    args: Record<string, unknown>,
  ): Promise<{ isError: boolean; data: Record<string, unknown> }>;
  close(): Promise<void>;
}

/**
 * Connects Genie Agent to the exact 8 MCP tools via the official MCP Client SDK.
 * Uses StreamableHTTPClientTransport when USE_REMOTE_MCP=true, or InMemoryTransport
 * linked directly to createTwiggyMcpServer(userId) otherwise.
 */
export async function createMcpToolSession(
  userId: string,
  bearerToken?: string,
): Promise<McpToolSession> {
  const client = new Client(
    { name: 'twiggy-genie-agent', version: '1.0.0' },
    { capabilities: {} },
  );

  const useRemote =
    process.env.USE_REMOTE_MCP === 'true' &&
    Boolean(process.env.MCP_SERVER_URL) &&
    Boolean(bearerToken);

  if (useRemote) {
    const transport = new StreamableHTTPClientTransport(
      new URL(process.env.MCP_SERVER_URL!),
      {
        requestInit: {
          headers: {
            Authorization: `Bearer ${bearerToken}`,
          },
        },
      },
    );
    await client.connect(transport);

    return {
      async listTools() {
        const res = await client.listTools();
        return res.tools.map((t) => ({
          name: t.name,
          description: t.description ?? '',
          inputSchema: (t.inputSchema ?? { type: 'object', properties: {} }) as Record<
            string,
            unknown
          >,
        }));
      },
      async callTool(name, args) {
        const res = await client.callTool({ name, arguments: args });
        const data = parseMcpResult(res);
        return { isError: Boolean(res.isError), data };
      },
      async close() {
        await transport.close();
      },
    };
  }

  const server = createTwiggyMcpServer(userId);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);

  return {
    async listTools() {
      const res = await client.listTools();
      return res.tools.map((t) => ({
        name: t.name,
        description: t.description ?? '',
        inputSchema: (t.inputSchema ?? { type: 'object', properties: {} }) as Record<
          string,
          unknown
        >,
      }));
    },
    async callTool(name, args) {
      const res = await client.callTool({ name, arguments: args });
      const data = parseMcpResult(res);
      return { isError: Boolean(res.isError), data };
    },
    async close() {
      await Promise.all([client.close(), server.close()]);
    },
  };
}

function parseMcpResult(res: Awaited<ReturnType<Client['callTool']>>): Record<string, unknown> {
  if (res.structuredContent && typeof res.structuredContent === 'object') {
    return res.structuredContent as Record<string, unknown>;
  }
  const contentArr = Array.isArray(res.content) ? res.content : [];
  const firstText = contentArr.find(
    (c): c is { type: 'text'; text: string } =>
      typeof c === 'object' && c !== null && c.type === 'text' && typeof c.text === 'string',
  );
  if (firstText) {
    try {
      return JSON.parse(firstText.text) as Record<string, unknown>;
    } catch {
      return { text: firstText.text };
    }
  }
  return {};
}
