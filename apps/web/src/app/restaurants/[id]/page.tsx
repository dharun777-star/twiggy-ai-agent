'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Flame,
  Loader2,
  Plus,
  ShieldAlert,
  Star,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { CartPanel } from '@/components/CartPanel';
import { api, ApiClientError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { DishDetail } from '@/lib/types';

export default function RestaurantMenuPage() {
  const params = useParams();
  const router = useRouter();
  const restaurantId = String(params?.id ?? '');
  const { token, user, setCartDirect } = useAuth();

  const [restaurant, setRestaurant] = useState<{
    id: string;
    name: string;
    city: string;
    cuisine: string;
    description: string;
    rating: number;
    openHours: string;
    isOpen: boolean;
    estimatedEtaMinutes: number;
    deliveryFeeRupees: number;
  } | null>(null);
  const [dishes, setDishes] = useState<DishDetail[]>([]);
  const [filterText, setFilterText] = useState('');
  const [onlySafe, setOnlySafe] = useState(false);
  const [loading, setLoading] = useState(true);
  const [addingDishId, setAddingDishId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadMenu = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getRestaurantMenu(restaurantId, token);
      setRestaurant(data.restaurant);
      setDishes(data.dishes);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to load menu');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, token]);

  useEffect(() => {
    if (restaurantId) {
      loadMenu();
    }
  }, [restaurantId, loadMenu]);

  async function handleAddDish(dish: DishDetail, mode: 'increment' | 'replace_cart' = 'increment') {
    if (!token) {
      router.push('/auth');
      return;
    }
    setActionError(null);
    setAddingDishId(dish.id);
    try {
      const updatedCart = await api.addToCart(token, {
        dishId: dish.id,
        quantity: 1,
        mode,
      });
      setCartDirect(updatedCart);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'DIFFERENT_RESTAURANT') {
        if (
          window.confirm(
            'Your cart has items from another restaurant. Replace your cart with this item?',
          )
        ) {
          await handleAddDish(dish, 'replace_cart');
        }
      } else {
        setActionError(err instanceof Error ? err.message : 'Cannot add dish to cart');
      }
    } finally {
      setAddingDishId(null);
    }
  }

  const visibleDishes = dishes.filter((d) => {
    if (onlySafe && !d.isSafeForUser) return false;
    if (filterText.trim()) {
      return d.name.toLowerCase().includes(filterText.trim().toLowerCase());
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-[#FAFAFA]">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <Link
          href="/discover"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Discover
        </Link>

        {loading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="h-6 w-6 animate-spin text-orange-600" />
          </div>
        ) : !restaurant ? (
          <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
            {actionError ?? 'Restaurant not found'}
          </div>
        ) : (
          <div className="mt-4 grid gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-8">
              {/* Restaurant Header */}
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700">
                        {restaurant.cuisine}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          restaurant.isOpen
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {restaurant.isOpen ? 'Open Now' : 'Currently Closed'}
                      </span>
                    </div>
                    <h1 className="mt-2 text-2xl font-bold text-slate-950">
                      {restaurant.name}
                    </h1>
                    <p className="mt-1 text-xs text-slate-500">
                      {restaurant.city} • Hours: {restaurant.openHours}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 text-xs">
                    <div className="rounded-xl bg-emerald-50 px-3 py-2 text-center">
                      <p className="flex items-center justify-center gap-1 font-bold text-emerald-700">
                        <Star className="h-3.5 w-3.5 fill-emerald-600" />
                        {restaurant.rating.toFixed(1)}
                      </p>
                      <p className="text-[10px] text-emerald-600">Rating</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2 text-center">
                      <p className="flex items-center justify-center gap-1 font-bold text-slate-800">
                        <Clock className="h-3.5 w-3.5 text-orange-500" />
                        {restaurant.estimatedEtaMinutes}m
                      </p>
                      <p className="text-[10px] text-slate-500">Est. ETA</p>
                    </div>
                  </div>
                </div>

                <p className="mt-3 text-xs text-slate-600">{restaurant.description}</p>

                {!restaurant.isOpen && (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      This restaurant is currently closed and cannot accept new orders.
                    </span>
                  </div>
                )}
              </section>

              {actionError && (
                <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}

              {/* Menu Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filter dishes by name..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs outline-none focus:border-orange-500 sm:w-64"
                />
                {user && (
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                    <input
                      type="checkbox"
                      checked={onlySafe}
                      onChange={(e) => setOnlySafe(e.target.checked)}
                      className="rounded border-slate-300 text-orange-600"
                    />
                    <span>Show only safe dishes for my profile</span>
                  </label>
                )}
              </div>

              {/* Dishes List */}
              <div className="space-y-3">
                {visibleDishes.map((dish) => (
                  <div
                    key={dish.id}
                    className={`flex flex-col justify-between gap-4 rounded-2xl border bg-white p-4 shadow-sm sm:flex-row sm:items-center ${
                      !dish.isSafeForUser
                        ? 'border-red-100 bg-red-50/20 opacity-85'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-block h-3 w-3 rounded-sm border ${
                            dish.vegType === 'veg'
                              ? 'border-emerald-600 bg-emerald-500'
                              : dish.vegType === 'egg'
                                ? 'border-amber-600 bg-amber-500'
                                : 'border-red-600 bg-red-500'
                          }`}
                          title={dish.vegType}
                        />
                        <h3 className="text-sm font-bold text-slate-900">
                          {dish.name}
                        </h3>
                        {dish.jainFriendly && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Jain-friendly
                          </span>
                        )}
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-orange-700">
                          <Flame className="h-3 w-3" />
                          Spice {dish.spiceLevel}/5
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span className="font-bold text-slate-900">
                          ₹{dish.priceRupees}
                        </span>
                        <span>Prep: {dish.prepMinutes}m</span>
                        <span>ETA: ~{dish.estimatedEtaMinutes}m</span>
                        <span>★ {dish.rating.toFixed(1)}</span>
                      </div>

                      {dish.allergens.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {dish.allergens.map((a) => (
                            <span
                              key={a}
                              className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                            >
                              Allergen: {a.replace('_', ' ')}
                            </span>
                          ))}
                        </div>
                      )}

                      {!dish.isSafeForUser && dish.safetyWarning && (
                        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-red-600">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          <span>Blocked: {dish.safetyWarning}</span>
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={
                        !restaurant.isOpen ||
                        !dish.isSafeForUser ||
                        addingDishId === dish.id
                      }
                      onClick={() => handleAddDish(dish)}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                    >
                      {addingDishId === dish.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {!restaurant.isOpen
                          ? 'Closed'
                          : !dish.isSafeForUser
                            ? 'Unsafe'
                            : 'Add to Cart'}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-4">
              <div className="sticky top-20">
                <CartPanel onOrderPlaced={() => router.push('/orders')} />
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
