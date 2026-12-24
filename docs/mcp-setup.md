# Twiggy Genie MCP Server — Setup & Inspector Guide

## Overview

Twiggy Genie exposes an authenticated remote **Model Context Protocol (MCP)** server using the official `@modelcontextprotocol/sdk` (`1.32.3`) over **Streamable HTTP** at:

```
POST /mcp
GET  /mcp
DELETE /mcp
```

Every request requires `Authorization: Bearer <token>`.

## Obtaining a Bearer Token

### Option A: Normal User Account
Register or log in via the Commerce API (`POST /api/auth/register` or `POST /api/auth/login`), or copy your live configuration from `/profile#mcp` in the Twiggy Genie Web UI.

### Option B: Evaluation / Sandbox Token
Generate an isolated user profile token in one call:

```bash
curl -X POST http://localhost:4000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{
    "diet": "veg",
    "allergens": ["peanuts"],
    "city": "Bangalore",
    "budget": 500
  }'
```

Response:
```json
{
  "token": "<generated-user-bearer-token>"
}
```

## Connecting MCP Inspector

1. Start PostgreSQL (`npm run db:start`) and the MCP server (`npm run dev:mcp`).
2. Launch MCP Inspector:
   ```bash
   npx @modelcontextprotocol/inspector
   ```
3. In the Inspector UI:
   - **Transport Type**: `Streamable HTTP`
   - **URL**: `http://localhost:4001/mcp`
   - **Authentication / Headers**:
     - Header Name: `Authorization`
     - Header Value: `Bearer <YOUR_TOKEN>`
4. Click **Connect**, then inspect **Tools** (`listTools`) and invoke any of the 8 tools.

## Claude Desktop / Cursor Configuration

Add the following to your `claude_desktop_config.json` or `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://localhost:4001/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_TOKEN>"
      }
    }
  }
}
```

## Exposed MCP Tools (8)

1. `search_restaurants` — City, cuisine, diet, allergen, price, rating, spice level, and ETA filtering.
2. `get_menu` — Restaurant details and menu items filtered safely for the user's dietary/allergen profile.
3. `add_to_cart` — Validates open restaurant status, dietary rules, allergen safety, quantity, and budget before updating cart.
4. `view_cart` — Returns current items, quantities, subtotal, distance-based delivery charge, total, and ETA.
5. `preview_order` — Revalidates cart & restrictions and issues a backend-signed, expiring `confirmationId`.
6. `place_order` — Atomically claims `confirmationId`, verifies unchanged cart & user ownership, enforces > ₹2,000 re-confirmation, and creates the order.
7. `track_order` — Returns live order lifecycle status and history (strictly owner-scoped).
8. `cancel_order` — Cancels eligible orders (`PLACED` or `ACCEPTED`) and rejects non-cancellable stages.
