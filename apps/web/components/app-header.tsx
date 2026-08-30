'use client';

import Link from 'next/link';
import { useState } from 'react';
import { LogOut, Plus, LayoutGrid } from 'lucide-react';
import { Logo } from './logo';
import { Button } from './ui/button';
import { CreditPill } from './ui/credit-pill';
import { useAuth } from '@/lib/auth-context';
import { initials } from '@/lib/utils';

export function AppHeader() {
  const { user, credits, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ink-950/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6">
        <div className="flex items-center gap-6">
          <Link href="/app" aria-label="Dashboard">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-1 sm:flex">
            <Link
              href="/app"
              className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-white/60 transition-colors hover:bg-white/[0.05] hover:text-white"
            >
              <LayoutGrid className="h-4 w-4" />
              Projects
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {credits && (
            <CreditPill balance={credits.balance} reserved={credits.reserved} />
          )}
          <Link href="/app/create" className="hidden sm:block">
            <Button size="sm" leftIcon={<Plus className="h-4 w-4" />}>
              New Reel
            </Button>
          </Link>

          <div className="relative">
            <button
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Account menu"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-sheen text-xs font-semibold text-white shadow-glow ring-1 ring-white/10 transition-transform hover:scale-105"
            >
              {initials(user?.name, user?.email)}
            </button>
            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setMenuOpen(false)}
                />
                <div className="glass-strong absolute right-0 top-11 z-20 w-56 rounded-xl p-1.5 shadow-pop">
                  <div className="border-b border-line px-3 py-2.5">
                    <p className="truncate text-sm font-medium text-white">
                      {user?.name || 'Creator'}
                    </p>
                    <p className="truncate text-xs text-white/45">
                      {user?.email}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      logout();
                    }}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-white/70 transition-colors hover:bg-white/[0.06] hover:text-white"
                  >
                    <LogOut className="h-4 w-4" />
                    Log out
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
