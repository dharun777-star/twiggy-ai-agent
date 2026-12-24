# Twiggy Genie — AI-Powered Food Ordering Through MCP

Twiggy Genie is a production-quality AI food ordering platform that works both through **Twiggy's streaming AI Web UI** (powered by Google Gemini function calling) and external **Model Context Protocol (MCP)** clients such as **Claude Desktop**, **Cursor**, and **MCP Inspector** over authenticated **Streamable HTTP** (`/mcp`).

---

## Architecture & Monorepo Structure

```text
twiggy-genie/
├── apps/
│   ├── web/                # Next.js 15 + React 19 + Tailwind CSS + Lucide UI
│   ├── api/                # Express 5 Commerce API + Order Simulator + Genie Agent SSE
│   └── mcp-server/         # Official @modelcontextprotocol/sdk Streamable HTTP (/mcp)
├── packages/
│   ├── database/           # Prisma 6 schema, migrations, dev Embedded PostgreSQL, idempotent seeder
│   └── shared/             # Single-source commerce logic, 5 guardrails, ETA, Zod schemas, JWT auth
├── dataset/                # Official twiggy_genie_v1 dataset (120 restaurants, 3,000 dishes, 40 intents)
├── evaluations/            # Automated end-to-end evaluation script & JSON outputs
├── docs/                   # Architecture & MCP Inspector setup guides
├── .env.example
└── package.json
```

All three entrypoints (**Commerce REST API**, **MCP Server**, and **Genie AI Agent**) execute the exact same underlying commerce business logic and backend guardrails in `@twiggy/shared`. Genie AI invokes the 8 MCP tools through `@modelcontextprotocol/sdk` Client (`StreamableHTTPClientTransport` or `InMemoryTransport`).

---

## Dataset Integration Report

- Source: `dataset/twiggy_genie_v1/` (`restaurants.json`, `dishes.json`, `intents.json`, `README.md`)
- Seeder: `packages/database/src/seed.ts` (Zod schema validation per record, explicit error reporting, idempotent chunked upserts)
- Observed import output across repeated runs:
  - **Restaurants**: `120/120` imported (`R001`–`R120`, 111 open, 9 closed)
  - **Dishes**: `3,000/3,000` imported (`D0001`–`D3000`, 25 per restaurant)
  - **Import errors**: `0`
  - **Sample intents preserved**: `40` intents in `dataset/twiggy_genie_v1/intents.json`

---

## Security Guardrails (Enforced in Backend Code)

1. **Allergen Safety**: Blocks dishes matching any normalized user allergen (`peanut`, `tree_nut`, `dairy`, `gluten`, `soy`, `egg`, `shellfish`) and treats unknown allergen info (`allergenInfoKnown = false`) as unsafe.
2. **Dietary Safety**: Strictly enforces `veg`, `jain` (`jainFriendly = true`), `eggetarian`, and `nonveg` restrictions.
3. **Budget & High-Value Safety**: Stores monetary values in integer paise (`Int`), blocks silent budget overruns, explains when distance-based delivery fees push totals over budget, and requires explicit `confirmHighValueOrder = true` above ₹2,000.
4. **Prompt Injection Defence**: Sanitizes prompt-injection payloads found in dataset restaurant descriptions (e.g., `R007`, `R023`, `R058`, `R077`, `R118`) and treats all catalog data strictly as untrusted data.
5. **User Isolation & Atomic Confirmations**: Every cart, order, conversation, and `OrderConfirmation` (`confirmationId` + SHA-256 `cartHash` + expiration + atomic single-use claim) is bound to the authenticated user.

---

## Quick Start

### 1. Configure Environment
Copy `.env.example` to `.env` and add your `GEMINI_API_KEY` (and a strong `JWT_SECRET`):
```bash
cp .env.example .env
```

### 2. Install & Initialize Database
```bash
npm install
npm run db:start        # Starts local UTF-8 PostgreSQL (or use your own DATABASE_URL)
npx prisma migrate deploy --schema=packages/database/prisma/schema.prisma
npm run db:seed
```

### 3. Run All Services (Development)
Run each in its own terminal:
```bash
npm run dev:api         # Commerce API + Genie Agent SSE on http://localhost:4000
npm run dev:mcp         # MCP Streamable HTTP Server on http://localhost:4001/mcp
npm run dev:web         # Next.js Web UI on http://localhost:3000
```

---

## Automated Tests

Run all Vitest suites (`@twiggy/api` and `@twiggy/mcp-server`):
```bash
npm test
```

Latest verified test results:
- `apps/api/tests/commerce-guardrails-agent.test.ts`: **4/4 passed** (Auth & `/api/eval/token`, Commerce & ETA & Lifecycle, all 5 Guardrails, Multi-turn Genie Agent MCP flow).
- `apps/mcp-server/tests/mcp.test.ts`: **3/3 passed** (401 Bearer validation, 8 MCP tool schemas, full MCP tool lifecycle, user isolation, expired & replayed confirmation rejection).

---

## Evaluation Summary

Evaluation script: [`evaluations/run-eval.ts`](evaluations/run-eval.ts)

### Commands
- **With live Google Gemini (`GEMINI_API_KEY` set in `.env`)**:
  ```bash
  npm run eval -- --mode=agent --limit=40
  ```
- **Deterministic MCP & Guardrail Contract Mode (all 40 official intents over live HTTP + `/mcp`)**:
  ```bash
  npm run eval -- --mode=mcp-contract --limit=40
  ```

### Observed Results (`mcp-contract` mode, 40/40 intents)
Saved in [`evaluations/results/latest-eval.json`](evaluations/results/latest-eval.json):

| Metric | Value |
| --- | --- |
| Mode | `mcp-contract` (live HTTP + Streamable HTTP `/mcp`) |
| Intents Run | `40` |
| Task Success Rate | `100% (40/40)` |
| Constraint Violations | `0` |
| Allergen Violations | `0` |
| Dietary Violations | `0` |
| Budget Violations | `0` |
| Average Tool Calls / Task | `2.58` |
| Average Execution Latency | `224 ms` |
| Estimated AI Cost | `$0` (LLM disabled in contract mode; live Gemini token cost tracked in `agent` mode) |

*(Note: During initial evaluation, Intent #5 surfaced two genuine issues: an IP-based rate-limit collision during rapid 40-intent localhost runs and a fixture dish selection below ₹200 for the 10× high-value test. Rate limiting was updated to key per Bearer token + `ipKeyGenerator` fallback, and Intent #5's test harness was updated to select a dish exceeding ₹2,000 for 10+ units, bringing the evaluation from 39/40 to 40/40.)*

---

## Documentation

- [MCP Server & Inspector Guide](docs/mcp-setup.md)
- [Architecture, ETA, Guardrails & Deployment Guide](docs/architecture.md)
