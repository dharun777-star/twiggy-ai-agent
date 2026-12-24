'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Compass,
  LogOut,
  Package,
  Sparkles,
  User,
  UtensilsCrossed,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, cart, logout } = useAuth();

  const navLinks = [
    { href: '/genie', label: 'Genie AI', icon: Sparkles },
    { href: '/discover', label: 'Discover', icon: Compass },
    { href: '/orders', label: 'Orders', icon: Package },
    { href: '/profile', label: 'Profile', icon: User },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 text-white shadow-sm transition-transform group-hover:scale-105">
            <UtensilsCrossed className="h-5 w-5" />
          </div>
          <div className="flex flex-col">
            <span className="text-base font-bold tracking-tight text-slate-900">
              Twiggy <span className="text-orange-600">Genie</span>
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              MCP Food Agent
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-orange-50 text-orange-600'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          {cart && cart.itemCount > 0 && (
            <Link
              href="/genie"
              className="hidden items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700 sm:flex"
            >
              <span>{cart.itemCount} item{cart.itemCount > 1 ? 's' : ''}</span>
              <span>•</span>
              <span>₹{cart.totalRupees}</span>
            </Link>
          )}

          {user ? (
            <div className="flex items-center gap-2">
              <Link
                href="/profile"
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span className="max-w-[110px] truncate">{user.name}</span>
                <span className="hidden rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase text-orange-600 sm:inline">
                  {user.diet}
                </span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  logout();
                  router.push('/');
                }}
                title="Log out"
                className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Link
              href="/auth"
              className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-orange-700"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
