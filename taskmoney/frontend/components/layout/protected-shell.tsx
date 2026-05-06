"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BadgeDollarSign,
  Bell,
  CandlestickChart,
  CreditCard,
  Flag,
  LayoutDashboard,
  ListTodo,
  Menu,
  PiggyBank,
  WalletCards,
  X
} from "lucide-react";

import { DataControls } from "@/components/layout/data-controls";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { t } = useI18n();
  const navItems = [
    { href: "/dashboard", label: t.nav.dashboard, icon: LayoutDashboard },
    { href: "/tasks", label: t.nav.tasks, icon: ListTodo },
    { href: "/finances", label: t.nav.finances, icon: WalletCards },
    { href: "/goals", label: t.nav.goals, icon: Flag },
    { href: "/debts", label: t.nav.debts, icon: BadgeDollarSign },
    { href: "/assets", label: t.nav.assets, icon: CandlestickChart },
    { href: "/subscriptions", label: t.nav.subscriptions, icon: CreditCard }
  ];

  return (
    <div className="flex h-full flex-col">
      <Link href="/dashboard" className="mb-8 flex items-center gap-3" onClick={onNavigate}>
        <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <PiggyBank className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-semibold">TaskMoney</p>
          <p className="text-xs text-muted-foreground">{t.app.tagline}</p>
        </div>
      </Link>
      <nav className="space-y-1">
        {navItems.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              href={item.href}
              key={item.href}
              onClick={onNavigate}
              className={cn(
                "flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                active && "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
              )}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto rounded-lg border bg-card p-4">
        <div className="flex items-start gap-3">
          <Bell className="mt-0.5 h-4 w-4 text-primary" />
          <div>
            <p className="text-sm font-medium">{t.app.offlineTitle}</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {t.app.offlineDescription}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProtectedShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { t } = useI18n();

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed left-0 top-0 hidden h-screen w-72 border-r bg-card p-6 lg:block">
        <Sidebar />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm lg:hidden">
          <div className="h-full w-80 max-w-[85vw] border-r bg-card p-5 shadow-lg">
            <div className="mb-5 flex justify-end">
              <Button variant="ghost" size="icon" title={t.app.closeMenu} onClick={() => setMobileOpen(false)}>
                <X className="h-5 w-5" />
              </Button>
            </div>
            <Sidebar onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      ) : null}

      <div className="lg:pl-72">
        <header className="sticky top-0 z-30 flex min-h-16 flex-col gap-3 border-b bg-background/90 px-4 py-3 backdrop-blur md:px-8 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex w-full items-center gap-3 xl:w-auto">
            <Button variant="outline" size="icon" title={t.app.openMenu} className="lg:hidden" onClick={() => setMobileOpen(true)}>
              <Menu className="h-5 w-5" />
            </Button>
            <div>
              <p className="text-sm font-semibold">{t.app.workspace}</p>
              <p className="text-xs text-muted-foreground">{t.app.workspaceSubtitle}</p>
            </div>
          </div>
          <div className="flex w-full flex-wrap items-center justify-between gap-2 xl:w-auto xl:justify-end">
            <DataControls />
            <ThemeToggle />
          </div>
        </header>
        <main className="px-4 py-6 md:px-8">{children}</main>
      </div>
    </div>
  );
}
