# 🍔 Twiggy Genie — AI-Powered Food Ordering Platform

An intelligent food ordering platform powered by **Google Gemini, Model Context Protocol (MCP), and PostgreSQL**. Twiggy Genie enables users to discover restaurants, explore dishes, manage carts, and place orders through a conversational AI experience.

It also exposes its commerce capabilities through an authenticated MCP server, allowing compatible AI clients such as Claude Desktop, Cursor, and MCP Inspector to interact with its tools.

---

## ✨ Features

### 🤖 AI-Powered Food Ordering
- Conversational food discovery using Google Gemini.
- Natural-language understanding of food preferences and ordering requests.
- AI agent integration with MCP tools.
- Streaming responses through Server-Sent Events (SSE).

### 🍽️ Restaurant & Dish Discovery
- Restaurant browsing and discovery.
- Dish information, pricing, ratings, and availability.
- Dietary preference-based filtering.
- Dataset containing 120 restaurants and 3,000 dishes.

### 🛒 Smart Cart & Order Management
- Add and manage cart items.
- Calculate order totals and delivery fees.
- Secure order confirmation.
- Order lifecycle and status tracking.
- Automated order status simulation.

### 🛡️ Safety & Security
- Allergen-aware food filtering.
- Vegetarian, non-vegetarian, Jain, and eggetarian restrictions.
- Budget protection and high-value order confirmation.
- JWT-based authentication.
- User-specific cart and order isolation.
- Prompt-injection defence for untrusted restaurant descriptions.
- Expiring, single-use order confirmations.

### 🔌 Model Context Protocol Integration
- Dedicated MCP server.
- Streamable HTTP transport.
- Eight MCP tools for commerce operations.
- Authentication using Bearer tokens.
- Compatible with MCP-enabled clients.

### 📍 Delivery Intelligence
- Distance-based delivery fee calculation.
- Haversine distance calculation.
- Estimated delivery time based on preparation and travel time.
- City-coordinate fallback when address coordinates are unavailable.

---

## 🏗️ System Architecture

```text
                 USER
                   |
                   v
          NEXT.JS WEB APPLICATION
                   |
                   v
             EXPRESS API
                   |
          +--------+--------+
          |                 |
          v                 v
     GEMINI AI AGENT     COMMERCE API
          |
          v
      MCP CLIENT
          |
          v
      MCP SERVER
          |
          v
    SHARED COMMERCE LOGIC
          |
          v
     PRISMA ORM
          |
          v
     POSTGRESQL DATABASE
```

All commerce operations and backend guardrails are centralized in the shared package.

---

## 🧰 Tech Stack

| Category | Technologies |
|---|---|
| Frontend | Next.js 15, React 19 |
| Styling | Tailwind CSS, Lucide |
| Backend | Node.js, Express 5 |
| Language | TypeScript |
| AI | Google Gemini |
| AI Integration | Model Context Protocol (MCP) |
| Database | PostgreSQL |
| ORM | Prisma 6 |
| Validation | Zod |
| Authentication | JWT |
| Testing | Vitest |
| Package Management | npm Workspaces |

---

## 📁 Project Structure

```text
twiggy-ai-agent/
│
├── apps/
│   ├── web/                  # Next.js frontend
│   ├── api/                  # Express API and AI agent
│   └── mcp-server/           # MCP server
│
├── packages/
│   ├── database/             # Prisma schema and database logic
│   └── shared/               # Shared commerce business logic
│
├── dataset/
│   └── twiggy_genie_v1/
│       ├── restaurants.json
│       ├── dishes.json
│       └── intents.json
│
├── evaluations/              # Evaluation scripts and results
├── docs/                     # Architecture and MCP documentation
├── .env.example
└── package.json
```

---

## ⚙️ Getting Started

### Prerequisites

- Node.js
- npm
- PostgreSQL database
- Google Gemini API key

### 1. Clone the repository

```bash
git clone https://github.com/elankathir14/twiggy-ai-agent.git

cd twiggy-ai-agent
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the project root using `.env.example`.

```env
DATABASE_URL="your_postgresql_connection_string"

JWT_SECRET="your_secure_random_secret"
JWT_EXPIRES_IN="7d"

LLM_PROVIDER="gemini"
GEMINI_API_KEY="your_gemini_api_key"
GEMINI_MODEL="gemini-2.5-flash"

API_PORT=4000
MCP_PORT=4001
WEB_PORT=3000

NEXT_PUBLIC_API_URL=""
INTERNAL_API_URL="http://127.0.0.1:4000"
INTERNAL_MCP_URL="http://127.0.0.1:4001"

MCP_SERVER_URL="http://localhost:4001/mcp"

CORS_ORIGIN="http://localhost:3000"

ORDER_SIMULATOR_ENABLED="true"
ORDER_SIMULATOR_INTERVAL_MS="15000"
CONFIRMATION_TTL_SECONDS="600"
```

Never commit real API keys, database passwords, or JWT secrets.

### 4. Initialize the database

```bash
npx prisma migrate deploy --schema=packages/database/prisma/schema.prisma
```

Import the restaurant and dish dataset:

```bash
npm run db:seed
```

### 5. Start the applications

Run each service in a separate terminal.

**Backend API**

```bash
npm run dev:api
```

**MCP Server**

```bash
npm run dev:mcp
```

**Frontend**

```bash
npm run dev:web
```

### Local URLs

| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| Backend API | http://localhost:4000 |
| API Health | http://localhost:4000/health |
| MCP Server | http://localhost:4001/mcp |
| MCP Health | http://localhost:4001/health |

---

## 🔐 Backend Security Guardrails

Twiggy Genie implements multiple backend-level protections:

1. **Allergen Protection:** Prevents unsafe dish recommendations based on user allergen preferences.
2. **Dietary Restrictions:** Enforces vegetarian, Jain, eggetarian, and non-vegetarian preferences.
3. **Budget Protection:** Prevents silent budget overruns and requires explicit confirmation for orders above ₹2,000.
4. **Prompt Injection Defence:** Treats restaurant and dish descriptions as untrusted input.
5. **User Isolation:** Restricts carts, orders, and conversations to authenticated users.
6. **Confirmation Integrity:** Uses cart hashes, expiration and atomic single-use confirmation handling.

---

## 🧪 Testing & Evaluation

Run automated tests:

```bash
npm test
```

Run deterministic MCP contract evaluation:

```bash
npm run eval -- --mode=mcp-contract --limit=40
```

Run AI-agent evaluation with a configured Gemini API key:

```bash
npm run eval -- --mode=agent --limit=40
```

### Documented Evaluation Results

| Metric | Result |
|---|---:|
| Evaluation intents | 40 |
| Successful tasks | 40/40 |
| Task success rate | 100% |
| Constraint violations | 0 |
| Allergen violations | 0 |
| Dietary violations | 0 |
| Budget violations | 0 |
| Average tool calls per task | 2.58 |
| Average execution latency | 224 ms |

*These are the repository's documented MCP contract evaluation results, not a guarantee of live production performance.*

---

## 🚀 Deployment

The application uses a multi-service deployment architecture.

| Component | Deployment Platform |
|---|---|
| Frontend | Vercel |
| Backend API | Render |
| MCP Server | Render |
| PostgreSQL Database | Neon |

### Deployment Configuration

**Frontend — Vercel**
- Root directory: `apps/web`
- Build command: `npm run build`
- Configure the API and MCP service URLs through environment variables.

**Backend API — Render**
- Root directory: repository root
- Build command: `npm install && npm run build:api`
- Start command: `npm run start:api`

**MCP Server — Render**
- Root directory: repository root
- Build command: `npm install && npm run build:mcp`
- Start command: `npm run start:mcp`

**Database — Neon**
- Create a PostgreSQL database.
- Configure `DATABASE_URL`.
- Apply Prisma migrations and seed the dataset.

---

## 📚 Documentation

- [Architecture & Deployment Guide](docs/architecture.md)
- [MCP Server & Inspector Guide](docs/mcp-setup.md)

---

## 👨‍💻 Repository

**GitHub:** https://github.com/elankathir14/twiggy-ai-agent

This repository is a fork of the original project. Please retain the original author's attribution and applicable license when redistributing or modifying the project.

---

## ⭐ Acknowledgements

Built using modern web technologies, AI-powered agent workflows, and the Model Context Protocol ecosystem.

If you find this project interesting, consider giving the repository a ⭐.

---

**Twiggy Genie — Making food ordering smarter with AI.** 🍔🤖
