'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api';
import type { CartData, UserProfileData } from './types';

const TOKEN_STORAGE_KEY = 'twiggy_genie_token';

interface AuthContextValue {
  token: string | null;
  user: UserProfileData | null;
  cart: CartData | null;
  loading: boolean;
  setSession: (token: string, user?: UserProfileData) => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshCart: () => Promise<void>;
  setCartDirect: (cart: CartData) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfileData | null>(null);
  const [cart, setCart] = useState<CartData | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshCartWithToken = useCallback(async (activeToken: string) => {
    try {
      const nextCart = await api.getCart(activeToken);
      setCart(nextCart);
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  const loadSession = useCallback(
    async (activeToken: string) => {
      try {
        const [{ user: me }, currentCart] = await Promise.all([
          api.me(activeToken),
          api.getCart(activeToken),
        ]);
        setToken(activeToken);
        setUser(me);
        setCart(currentCart);
      } catch {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        setToken(null);
        setUser(null);
        setCart(null);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    const saved =
      typeof window !== 'undefined'
        ? localStorage.getItem(TOKEN_STORAGE_KEY)
        : null;
    if (saved) {
      loadSession(saved);
    } else {
      setLoading(false);
    }
  }, [loadSession]);

  const setSession = useCallback(
    async (newToken: string, knownUser?: UserProfileData) => {
      localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
      setToken(newToken);
      if (knownUser) {
        setUser(knownUser);
        await refreshCartWithToken(newToken);
      } else {
        await loadSession(newToken);
      }
    },
    [loadSession, refreshCartWithToken],
  );

  const refreshUser = useCallback(async () => {
    if (!token) return;
    const { user: me } = await api.me(token);
    setUser(me);
  }, [token]);

  const refreshCart = useCallback(async () => {
    if (!token) return;
    await refreshCartWithToken(token);
  }, [token, refreshCartWithToken]);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setCart(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        cart,
        loading,
        setSession,
        refreshUser,
        refreshCart,
        setCartDirect: setCart,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
