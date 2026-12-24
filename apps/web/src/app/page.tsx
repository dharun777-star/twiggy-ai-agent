'use client';

import Link from 'next/link';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Compass,
  Cpu,
  Lock,
  ShieldAlert,
  Sparkles,
  Terminal,
  UtensilsCrossed,
  Zap,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/lib/auth-context';

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-slate-900">
      <Navbar />

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200/70 bg-white">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-gradient-to-b from-orange-50/80 via-amber-50/30 to-transparent" />
        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3.5 py-1.5 text-xs font-semibold text-orange-700">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Powered by Google Gemini &amp; Official MCP Protocol</span>
              </div>

              <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl lg:text-6xl">
                Your AI Food Ordering{' '}
                <span className="bg-gradient-to-r from-orange-500 to-amber-500 bg-clip-text text-transparent">
                  Genie.
                </span>
              </h1>

              <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate-600">
                Order food naturally through Twiggy Genie&apos;s streaming AI chat or
                connect external MCP assistants like Claude Desktop, Cursor, and MCP
                Inspector directly to our authenticated Streamable HTTP server. Every
                recommendation and checkout step is verified by deterministic
                backend guardrails.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  href={user ? '/genie' : '/auth'}
                  className="inline-flex items-center gap-2 rounded-2xl bg-orange-600 px-6 py-3.5 text-sm font-semibold text-white shadow-md shadow-orange-600/20 transition hover:bg-orange-700"
                >
                  <span>{user ? 'Open Genie Chat' : 'Get Started'}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/discover"
                  className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-slate-300 hover:bg-slate-50"
                >
                  <Compass className="h-4 w-4 text-orange-600" />
                  <span>Explore Food</span>
                </Link>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-6 text-xs font-medium text-slate-500">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  120 Restaurants &amp; 3,000 Dishes
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  Strict Allergen &amp; Diet Guardrails
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  Confirmation-Gated Checkout
                </span>
              </div>
            </div>

            {/* Interactive Preview Card */}
            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xl shadow-slate-200/60">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-600 text-white">
                      <UtensilsCrossed className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-900">Twiggy Genie</p>
                      <p className="text-[11px] text-emerald-600">MCP Connected • /mcp</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-orange-50 px-2.5 py-1 text-[10px] font-semibold text-orange-700">
                    VEG • NO PEANUT
                  </span>
                </div>

                <div className="mt-4 space-y-3 text-xs">
                  <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-slate-900 px-3.5 py-2.5 text-white">
                    &ldquo;Order something spicy under ₹300 that arrives in 30 minutes, no
                    peanuts, I&apos;m vegetarian.&rdquo;
                  </div>

                  <div className="space-y-1.5 rounded-2xl border border-slate-100 bg-slate-50 p-3 text-[11px] text-slate-600">
                    <p className="flex items-center gap-1.5 text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Searching Bengaluru restaurants (ETA ≤ 30 min)</span>
                    </p>
                    <p className="flex items-center gap-1.5 text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Filtered out non-veg &amp; peanut dishes</span>
                    </p>
                    <p className="flex items-center gap-1.5 text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Preview generated • Confirmation ID verified</span>
                    </p>
                  </div>

                  <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-orange-100 bg-orange-50/70 px-3.5 py-3 text-slate-800">
                    <p className="font-semibold text-slate-900">
                      Cart Preview Ready — ₹278 Total (24 mins ETA)
                    </p>
                    <p className="mt-1 text-slate-600">
                      1× Spicy Veg Dish from Chaat Hub (₹258 + ₹20 delivery). Reply{' '}
                      <span className="font-semibold text-orange-700">
                        &ldquo;Yes, place the order&rdquo;
                      </span>{' '}
                      to confirm!
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="text-center">
          <h2 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            Built for Real-World AI Commerce Safety
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-600">
            Unlike fragile prompt-only wrappers, Twiggy Genie enforces every safety,
            budget, and ownership rule inside PostgreSQL transactions and the MCP
            backend.
          </p>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: ShieldAlert,
              title: 'Allergen & Diet Guardrails',
              desc: 'Blocks peanuts, shellfish, dairy, gluten, soy, egg, and tree_nut conflicts, plus enforces strict Veg, Jain-friendly, and Eggetarian profiles.',
            },
            {
              icon: Lock,
              title: 'Atomic Confirmation Flow',
              desc: 'LLMs cannot invent confirmation IDs or place orders silently. Every checkout uses a backend-issued, single-use, expiring confirmation token.',
            },
            {
              icon: Cpu,
              title: 'Prompt Injection Defence',
              desc: 'Malicious directives inside restaurant descriptions are sanitized and treated strictly as untrusted data — never executed as instructions.',
            },
            {
              icon: Zap,
              title: 'Live ETA & Order Lifecycle',
              desc: 'Calculates Haversine travel time + prep time and tracks orders live from PLACED to DELIVERED with eligible cancellation.',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  {feat.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {feat.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works & Supported Assistants */}
      <section className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="grid gap-12 lg:grid-cols-2">
            <div>
              <h2 className="text-2xl font-bold text-slate-950">How Twiggy Genie Works</h2>
              <div className="mt-6 space-y-5">
                {[
                  {
                    step: '01',
                    title: 'Set Your Dietary & Budget Profile',
                    body: 'Choose your city, diet (Veg, Jain, Eggetarian, Non-Veg), allergens, and default budget.',
                  },
                  {
                    step: '02',
                    title: 'Ask Genie in Natural Language',
                    body: 'Genie inspects your request, runs MCP tools in real time, and shows live tool traces.',
                  },
                  {
                    step: '03',
                    title: 'Review Preview & Confirm Explicitly',
                    body: 'Inspect exact item prices, delivery fee, ETA, and confirm with a backend-verified token.',
                  },
                ].map((item) => (
                  <div key={item.step} className="flex gap-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-xs font-bold text-orange-700">
                      {item.step}
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600">{item.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-950 p-6 text-slate-100">
              <div className="flex items-center gap-2 text-orange-400">
                <Terminal className="h-4 w-4" />
                <span className="text-xs font-semibold uppercase tracking-wider">
                  Supported MCP Assistants
                </span>
              </div>
              <h3 className="mt-2 text-lg font-bold text-white">
                Connect Claude Desktop, Cursor, or MCP Inspector
              </h3>
              <p className="mt-2 text-xs text-slate-400">
                Twiggy MCP Server runs over Streamable HTTP at <code className="text-orange-300">/mcp</code> with
                Bearer token authentication and exposes all 8 typed commerce tools.
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                {['Twiggy Genie Web', 'Claude Desktop', 'Cursor IDE', 'MCP Inspector'].map(
                  (name) => (
                    <span
                      key={name}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200"
                    >
                      <Bot className="h-3.5 w-3.5 text-orange-400" />
                      {name}
                    </span>
                  ),
                )}
              </div>

              <pre className="mt-4 overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 text-[11px] leading-relaxed text-emerald-300">
{`{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://localhost:4001/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_TOKEN>"
      }
    }
  }
}`}
              </pre>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
