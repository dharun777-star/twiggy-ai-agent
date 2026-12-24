'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Clock,
  Filter,
  Loader2,
  MapPin,
  Search,
  Star,
  Utensils,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { RestaurantSummary } from '@/lib/types';

const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai'];
const CUISINES = [
  'All',
  'South Indian',
  'North Indian',
  'Chinese',
  'Biryani',
  'Street Food',
  'Healthy',
  'Desserts',
  'Seafood',
];

const CUISINE_GRADIENTS: Record<string, string> = {
  'South Indian': 'from-amber-500 to-orange-600',
  'North Indian': 'from-orange-500 to-red-600',
  Chinese: 'from-rose-500 to-orange-500',
  Biryani: 'from-amber-600 to-yellow-600',
  'Street Food': 'from-orange-400 to-pink-500',
  Healthy: 'from-emerald-500 to-teal-600',
  Desserts: 'from-pink-500 to-rose-500',
  Seafood: 'from-sky-500 to-indigo-600',
};

export default function DiscoverPage() {
  const { token, user } = useAuth();
  const [city, setCity] = useState('Bengaluru');
  const [cuisine, setCuisine] = useState('All');
  const [query, setQuery] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minRating, setMinRating] = useState('');
  const [maxEta, setMaxEta] = useState('');
  const [includeClosed, setIncludeClosed] = useState(true);

  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.city) {
      setCity(user.city);
    }
  }, [user?.city]);

  const fetchRestaurants = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.searchRestaurants(
        {
          city,
          cuisine: cuisine === 'All' ? undefined : cuisine,
          query: query.trim() || undefined,
          maxPrice: maxPrice ? Number(maxPrice) : undefined,
          minRating: minRating ? Number(minRating) : undefined,
          maxEta: maxEta ? Number(maxEta) : undefined,
          includeClosed,
          limit: 30,
        },
        token,
      );
      setRestaurants(res.restaurants);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load restaurants');
    } finally {
      setLoading(false);
    }
  }, [city, cuisine, query, maxPrice, minRating, maxEta, includeClosed, token]);

  useEffect(() => {
    fetchRestaurants();
  }, [fetchRestaurants]);

  return (
    <div className="min-h-screen bg-[#FAFAFA]">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-950">
              Discover Restaurants
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Showing restaurants in <strong>{city}</strong>
              {user
                ? ` filtered safely for your ${user.diet.toUpperCase()} profile`
                : ''}
              .
            </p>
          </div>
          <Link
            href="/genie"
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-orange-700"
          >
            Ask Genie Instead →
          </Link>
        </div>

        {/* Search & Filters */}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="grid gap-3 md:grid-cols-6">
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search restaurants or dishes..."
                className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none focus:border-orange-500"
              />
            </div>

            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-orange-500"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={cuisine}
              onChange={(e) => setCuisine(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-orange-500"
            >
              {CUISINES.map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All Cuisines' : c}
                </option>
              ))}
            </select>

            <input
              type="number"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="Max ₹ price"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-orange-500"
            />

            <input
              type="number"
              value={maxEta}
              onChange={(e) => setMaxEta(e.target.value)}
              placeholder="Max ETA (min)"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-orange-500"
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-1.5 text-slate-600">
                <Filter className="h-3.5 w-3.5 text-orange-600" />
                <span>Min Rating:</span>
                <select
                  value={minRating}
                  onChange={(e) => setMinRating(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                >
                  <option value="">Any</option>
                  <option value="3.5">3.5+</option>
                  <option value="4.0">4.0+</option>
                  <option value="4.5">4.5+</option>
                </select>
              </label>

              <label className="flex items-center gap-2 text-slate-600">
                <input
                  type="checkbox"
                  checked={includeClosed}
                  onChange={(e) => setIncludeClosed(e.target.checked)}
                  className="rounded border-slate-300 text-orange-600"
                />
                <span>Show closed restaurants</span>
              </label>
            </div>

            <span className="text-slate-400">
              {restaurants.length} restaurant{restaurants.length === 1 ? '' : 's'}
            </span>
          </div>
        </section>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-6 w-6 animate-spin text-orange-600" />
          </div>
        ) : error ? (
          <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
            {error}
          </div>
        ) : restaurants.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-12 text-center">
            <p className="text-sm font-semibold text-slate-800">
              No matching safe restaurants found
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Try loosening your price, ETA, or cuisine filters.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {restaurants.map((r) => {
              const grad =
                CUISINE_GRADIENTS[r.cuisine] ?? 'from-orange-500 to-amber-500';
              return (
                <Link
                  key={r.id}
                  href={`/restaurants/${r.id}`}
                  className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div
                    className={`relative flex h-32 items-end justify-between bg-gradient-to-br ${grad} p-4 text-white`}
                  >
                    <Utensils className="absolute right-4 top-4 h-12 w-12 opacity-20" />
                    <span className="rounded-lg bg-black/25 px-2.5 py-1 text-[11px] font-semibold backdrop-blur-sm">
                      {r.cuisine}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        r.isOpen
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-900/80 text-slate-200'
                      }`}
                    >
                      {r.isOpen ? 'Open' : 'Closed'}
                    </span>
                  </div>

                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-base font-bold text-slate-900 group-hover:text-orange-600">
                        {r.name}
                      </h2>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
                        <Star className="h-3 w-3 fill-emerald-600 text-emerald-600" />
                        {r.rating.toFixed(1)}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-orange-500" />
                        {r.estimatedEtaMinutes} mins
                      </span>
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {r.distanceKm} km
                      </span>
                      <span>{'₹'.repeat(r.priceBand)}</span>
                      <span>Delivery ₹{r.deliveryFeeRupees}</span>
                    </div>

                    <p className="mt-2.5 line-clamp-2 text-xs text-slate-500">
                      {r.description}
                    </p>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px]">
                      <span className="font-medium text-emerald-700">
                        {r.matchingSafeDishesCount} safe dish
                        {r.matchingSafeDishesCount === 1 ? '' : 'es'}
                      </span>
                      <span className="font-semibold text-orange-600">
                        View Menu →
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
