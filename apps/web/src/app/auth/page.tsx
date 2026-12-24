'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Check, Sparkles, UtensilsCrossed } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { DietValue } from '@/lib/types';

const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai'];
const DIETS: Array<{ value: DietValue; label: string; hint: string }> = [
  { value: 'veg', label: 'Vegetarian', hint: 'Plant & dairy dishes only' },
  { value: 'jain', label: 'Jain', hint: 'Strictly Jain-friendly dishes' },
  { value: 'eggetarian', label: 'Eggetarian', hint: 'Veg + egg dishes' },
  { value: 'nonveg', label: 'Non-Veg', hint: 'All cuisines allowed' },
];
const ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'];

export default function AuthPage() {
  const router = useRouter();
  const { setSession } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('register');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [diet, setDiet] = useState<DietValue>('veg');
  const [allergens, setAllergens] = useState<string[]>(['peanut']);
  const [budget, setBudget] = useState('500');
  const [addressLine, setAddressLine] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleAllergen(item: string) {
    setAllergens((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item],
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const res = await api.login({ email, password });
        await setSession(res.token, res.user);
      } else {
        if (name.trim().length < 2) {
          throw new Error('Please enter your name (at least 2 characters).');
        }
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        const parsedBudget = Number(budget);
        const res = await api.register({
          name: name.trim(),
          email: email.trim(),
          password,
          city,
          diet,
          allergens,
          budget: Number.isFinite(parsedBudget) && parsedBudget > 0 ? parsedBudget : undefined,
          addressLine: addressLine.trim() || undefined,
        });
        await setSession(res.token, res.user);
      }
      router.push('/genie');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickSandbox() {
    setError(null);
    setSubmitting(true);
    try {
      const parsedBudget = Number(budget);
      const { token } = await api.createDemoToken({
        diet,
        allergens,
        city,
        budget: Number.isFinite(parsedBudget) && parsedBudget > 0 ? parsedBudget : 500,
      });
      await setSession(token);
      router.push('/genie');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create quick session');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAFAFA]">
      <Navbar />
      <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-600 text-white">
                <UtensilsCrossed className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  {mode === 'register' ? 'Create Your Genie Profile' : 'Welcome Back'}
                </h1>
                <p className="text-xs text-slate-500">
                  Your diet, allergens, and budget are enforced on every order.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Sign Up &amp; Setup Profile
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Login
            </button>
          </div>

          {error && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav Sharma"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                />
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                />
              </div>
            </div>

            {mode === 'register' && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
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
                      className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Delivery Address (Optional)
                  </label>
                  <input
                    type="text"
                    value={addressLine}
                    onChange={(e) => setAddressLine(e.target.value)}
                    placeholder={`Default ${city} address`}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Dietary Preference
                  </label>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {DIETS.map((d) => (
                      <button
                        key={d.value}
                        type="button"
                        onClick={() => setDiet(d.value)}
                        className={`flex items-start justify-between rounded-xl border p-3 text-left transition ${
                          diet === d.value
                            ? 'border-orange-500 bg-orange-50/70'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div>
                          <p className="text-xs font-semibold text-slate-900">
                            {d.label}
                          </p>
                          <p className="text-[11px] text-slate-500">{d.hint}</p>
                        </div>
                        {diet === d.value && (
                          <Check className="h-4 w-4 text-orange-600" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Allergens to Block Automatically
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
              </>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-orange-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-700 disabled:opacity-50"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'register'
                  ? 'Create Account & Start Ordering'
                  : 'Sign In to Twiggy Genie'}
            </button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-5">
            <button
              type="button"
              disabled={submitting}
              onClick={handleQuickSandbox}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <Sparkles className="h-4 w-4 text-orange-600" />
              <span>Quick Start with Instant Profile ({city} • {diet.toUpperCase()})</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
