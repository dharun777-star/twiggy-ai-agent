'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  Copy,
  Loader2,
  Save,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { AiKeyCard } from '@/components/AiKeyCard';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { DietValue } from '@/lib/types';

const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai'];
const DIETS: Array<{ value: DietValue; label: string }> = [
  { value: 'veg', label: 'Vegetarian' },
  { value: 'jain', label: 'Jain' },
  { value: 'eggetarian', label: 'Eggetarian' },
  { value: 'nonveg', label: 'Non-Veg' },
];
const ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'];

export default function ProfilePage() {
  const router = useRouter();
  const { token, user, loading, refreshUser } = useAuth();

  const [name, setName] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [diet, setDiet] = useState<DietValue>('veg');
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState('');
  const [addressLine, setAddressLine] = useState('');

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!loading && !token) {
      router.replace('/auth');
      return;
    }
    if (user) {
      setName(user.name);
      setCity(user.city);
      setDiet(user.diet);
      setAllergens(user.allergens);
      setBudget(user.defaultBudgetRupees ? String(user.defaultBudgetRupees) : '');
      setAddressLine(user.deliveryAddress);
    }
  }, [loading, token, user, router]);

  function toggleAllergen(item: string) {
    setAllergens((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item],
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const parsedBudget = budget.trim() ? Number(budget) : null;
      await api.updateProfile(token, {
        name: name.trim(),
        city,
        diet,
        allergens,
        defaultBudget:
          parsedBudget !== null && Number.isFinite(parsedBudget) && parsedBudget > 0
            ? parsedBudget
            : null,
        addressLine: addressLine.trim(),
      });
      await refreshUser();
      setSavedMsg('Profile & safety guardrails updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  }

  const mcpEndpoint =
    typeof window !== 'undefined'
      ? `${window.location.origin}/mcp`
      : 'http://localhost:3000/mcp';

  const mcpSnippet = JSON.stringify(
    {
      mcpServers: {
        'twiggy-genie': {
          url: mcpEndpoint,
          headers: {
            Authorization: `Bearer ${token ?? '<YOUR_TOKEN>'}`,
          },
        },
      },
    },
    null,
    2,
  );

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA]">
        <Loader2 className="h-6 w-6 animate-spin text-orange-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFAFA]">
      <Navbar />

      <main className="mx-auto max-w-4xl space-y-8 px-4 py-8 sm:px-6">
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-2 text-orange-600">
            <ShieldCheck className="h-5 w-5" />
            <h1 className="text-xl font-bold text-slate-950">
              Profile &amp; Safety Preferences
            </h1>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            These restrictions are strictly enforced by the Commerce API and MCP
            server for every request.
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
              {error}
            </div>
          )}
          {savedMsg && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-700">
              {savedMsg}
            </div>
          )}

          <form onSubmit={handleSave} className="mt-6 space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  City
                </label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
                >
                  {CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Dietary Preference
                </label>
                <select
                  value={diet}
                  onChange={(e) => setDiet(e.target.value as DietValue)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
                >
                  {DIETS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Default Budget (₹)
                </label>
                <input
                  type="number"
                  min={50}
                  max={10000}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="No default limit"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Delivery Address
              </label>
              <input
                type="text"
                required
                value={addressLine}
                onChange={(e) => setAddressLine(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Allergens
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {ALLERGENS.map((item) => {
                  const active = allergens.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleAllergen(item)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium capitalize transition ${
                        active
                          ? 'border-red-300 bg-red-50 text-red-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {active ? `✕ ${item.replace('_', ' ')}` : item.replace('_', ' ')}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-orange-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </section>

        {/* AI Provider Key Config */}
        <AiKeyCard />

        {/* External MCP Config */}
        <section
          id="mcp"
          className="rounded-3xl border border-slate-200 bg-slate-950 p-6 text-slate-100 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-orange-400">
              <Terminal className="h-5 w-5" />
              <h2 className="text-lg font-bold text-white">
                External MCP Assistant Connection
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(mcpSnippet);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy MCP Config</span>
                </>
              )}
            </button>
          </div>

          <p className="mt-2 text-xs text-slate-400">
            Use this Streamable HTTP configuration in Claude Desktop, Cursor, or MCP
            Inspector to connect with your exact profile and live Bearer token:
          </p>

          <pre className="mt-4 overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900 p-4 text-[11px] leading-relaxed text-emerald-300">
            {mcpSnippet}
          </pre>
        </section>
      </main>
    </div>
  );
}
