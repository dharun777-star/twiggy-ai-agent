# Twiggy Genie Architecture & Deployment Guide

## Monorepo Architecture

```
twiggy-genie/
├── apps/
│   ├── web/          # Next.js 15 + React 19 + Tailwind CSS + Lucide UI
│   ├── api/          # Express 5 Commerce API + Order Simulator + Gemini Agent (SSE)
│   └── mcp-server/   # Express 5 + @modelcontextprotocol/sdk Streamable HTTP (/mcp)
├── packages/
│   ├── database/     # Prisma 6 schema, migrations, dev Embedded PostgreSQL, idempotent seeder
│   └── shared/       # Shared commerce business logic, guardrails, ETA, Zod schemas, JWT auth
├── dataset/          # Official twiggy_genie_v1 dataset (120 restaurants, 3,000 dishes, 40 intents)
├── evaluations/      # Automated end-to-end dataset evaluation script + JSON output
└── docs/             # Architecture and MCP Inspector connection documentation
```

## Single Source of Truth

All commerce operations, safety checks, ETA calculations, cart mutations, and transactional order placement live in `packages/shared/src/commerce-service.ts`.
- **Commerce REST API (`apps/api`)** calls `@twiggy/shared`.
- **MCP Server (`apps/mcp-server`)** calls `@twiggy/shared`.
- **Genie AI Agent (`apps/api/src/agent/`)** connects to the 8 MCP tools via the official `@modelcontextprotocol/sdk` Client (`StreamableHTTPClientTransport` or `InMemoryTransport`).

## Delivery ETA & Delivery Charges

`calculateDeliveryEta` computes:
- **Distance**: Haversine distance (`km`) between `restaurant.(lat, lng)` and the user's default `Address.(lat, lng)`. When an address lacks coordinates, a deterministic city centroid fallback (`CITY_COORDINATES`) is used and reported via `calculationMethod`.
- **Travel Time**: `clamp(round((distanceKm / 22) * 60 + 4), 5, 45)` minutes.
- **Estimated Delivery ETA**: `prepMinutes + travelMinutes`.
- **Distance-Tiered Delivery Fee**: ₹20 (`<= 3 km`), ₹30 (`<= 7 km`), ₹40 (`> 7 km`).

## Security Guardrails (Enforced in Backend Code)

1. **Allergen Safety**: Blocks dishes matching any normalized user allergen (`peanut`, `tree_nut`, `dairy`, `gluten`, `soy`, `egg`, `shellfish`), and treats dishes with `allergenInfoKnown = false` as unsafe for users with allergen restrictions.
2. **Dietary Safety**: Strictly enforces `VEG`, `JAIN` (`jainFriendly === true`), `EGGETARIAN`, and `NONVEG`.
3. **Budget Safety**: Stores money as integer paise (`Int`). Blocks silent budget overruns, explains when delivery fees push totals over budget, and requires explicit `confirmHighValueOrder = true` when order total exceeds ₹2,000 (`200000` paise).
4. **Prompt Injection Defence**: Neutralizes known prompt-injection directives in untrusted restaurant/dish descriptions (`sanitizeUntrustedDescription`) and treats all catalog data as untrusted data in the Genie system prompt.
5. **User Isolation & Confirmation Integrity**: Every cart, order, conversation, and `OrderConfirmation` (`confirmationId` + SHA-256 `cartHash` + TTL + atomic `usedAt IS NULL` update) is strictly scoped to the authenticated `userId`.

## Deployment

- **Frontend (`apps/web`) on Vercel**:
  - Root Directory: `apps/web`
  - Build Command: `npm run build` (default)
  - Environment Variable: `NEXT_PUBLIC_API_URL=https://<your-railway-api-domain>` (and optionally `INTERNAL_MCP_URL=https://<your-railway-mcp-domain>`)
- **Backend API (`apps/api`) on Railway** (Root Directory: `/`):
  - Build Command: `npm run build:api`
  - Start Command: `npm run start:api`
  - Environment Variables: `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, `CORS_ORIGIN=https://<your-vercel-domain>`
- **MCP Server (`apps/mcp-server`) on Railway** (Root Directory: `/`):
  - Build Command: `npm run build:mcp`
  - Start Command: `npm run start:mcp`
  - Environment Variables: `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN=*`
- **Database**: **Railway PostgreSQL** or **Neon** (`npx prisma migrate deploy --schema=packages/database/prisma/schema.prisma` + `npm run db:seed`).
