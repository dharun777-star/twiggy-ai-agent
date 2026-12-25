import { randomUUID } from 'node:crypto';
import express, { Request, Response } from 'express';
import cors from 'cors';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { prisma } from '@twiggy/database';
import {
  CommerceError,
  extractBearerToken,
  verifyAccessToken,
} from '@twiggy/shared';
import { createTwiggyMcpServer } from './server.js';

interface McpSessionEntry {
  userId: string;
  server: McpServer;
  transport: StreamableHTTPServerTransport;
}

export function createMcpApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*',
      exposedHeaders: ['mcp-session-id'],
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: Number(process.env.MCP_RATE_LIMIT_MAX ?? 300),
    keyGenerator: (req) =>
      req.headers.authorization || ipKeyGenerator(req.ip ?? '127.0.0.1'),
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'twiggy-genie-mcp',
      endpoint: '/mcp',
      transport: 'streamable-http',
    });
  });

  const sessions = new Map<string, McpSessionEntry>();

  async function authenticateRequest(req: Request): Promise<string> {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      throw new CommerceError(
        'UNAUTHORIZED',
        'Missing Authorization: Bearer <token> header',
        401,
      );
    }
    const payload = await verifyAccessToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true },
    });
    if (!user) {
      throw new CommerceError(
        'UNAUTHORIZED',
        'Authenticated user not found',
        401,
      );
    }
    return user.id;
  }

  function sendJsonRpcUnauthorized(res: Response, message: string, id: unknown = null) {
    res.status(401).json({
      jsonrpc: '2.0',
      error: {
        code: -32001,
        message,
      },
      id,
    });
  }

  app.post('/mcp', limiter, async (req: Request, res: Response) => {
    let userId: string;
    try {
      userId = await authenticateRequest(req);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unauthorized';
      sendJsonRpcUnauthorized(res, msg, req.body?.id ?? null);
      return;
    }

    const sessionId = req.headers['mcp-session-id'] as string | undefined;

    try {
      if (sessionId) {
        const existing = sessions.get(sessionId);
        if (!existing) {
          res.status(404).json({
            jsonrpc: '2.0',
            error: { code: -32004, message: 'MCP session not found' },
            id: req.body?.id ?? null,
          });
          return;
        }
        if (existing.userId !== userId) {
          res.status(403).json({
            jsonrpc: '2.0',
            error: { code: -32003, message: 'Forbidden: session belongs to another user' },
            id: req.body?.id ?? null,
          });
          return;
        }
        await existing.transport.handleRequest(req, res, req.body);
        return;
      }

      if (isInitializeRequest(req.body)) {
        const server = createTwiggyMcpServer(userId);
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          onsessioninitialized: (sid) => {
            sessions.set(sid, { userId, server, transport });
          },
        });

        transport.onclose = () => {
          if (transport.sessionId) {
            sessions.delete(transport.sessionId);
          }
          server.close().catch(() => {});
        };

        await server.connect(transport);
        await transport.handleRequest(req, res, req.body);
        return;
      }

      // Stateless Streamable HTTP fallback when a client sends a direct JSON-RPC call without session init
      const server = createTwiggyMcpServer(userId);
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });

      res.on('close', () => {
        transport.close().catch(() => {});
        server.close().catch(() => {});
      });

      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error('[mcp] Request handling error:', err);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32000,
            message: err instanceof Error ? err.message : 'Internal server error',
          },
          id: req.body?.id ?? null,
        });
      }
    }
  });

  app.get('/mcp', limiter, async (req: Request, res: Response) => {
    let userId: string;
    try {
      userId = await authenticateRequest(req);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unauthorized';
      sendJsonRpcUnauthorized(res, msg);
      return;
    }

    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    if (!sessionId || !sessions.has(sessionId)) {
      res.status(400).json({
        jsonrpc: '2.0',
        error: { code: -32000, message: 'Invalid or missing mcp-session-id' },
        id: null,
      });
      return;
    }

    const session = sessions.get(sessionId)!;
    if (session.userId !== userId) {
      res.status(403).json({
        jsonrpc: '2.0',
        error: { code: -32003, message: 'Forbidden: session belongs to another user' },
        id: null,
      });
      return;
    }

    await session.transport.handleRequest(req, res);
  });

  app.delete('/mcp', limiter, async (req: Request, res: Response) => {
    let userId: string;
    try {
      userId = await authenticateRequest(req);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unauthorized';
      sendJsonRpcUnauthorized(res, msg);
      return;
    }

    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    if (!sessionId || !sessions.has(sessionId)) {
      res.status(404).json({
        jsonrpc: '2.0',
        error: { code: -32004, message: 'Session not found' },
        id: null,
      });
      return;
    }

    const session = sessions.get(sessionId)!;
    if (session.userId !== userId) {
      res.status(403).json({
        jsonrpc: '2.0',
        error: { code: -32003, message: 'Forbidden' },
        id: null,
      });
      return;
    }

    await session.transport.handleRequest(req, res);
    sessions.delete(sessionId);
  });

  return app;
}
