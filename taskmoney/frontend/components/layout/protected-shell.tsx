"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  BadgeDollarSign,
  Bell,
  CandlestickChart,
  CreditCard,
  Flag,
  LayoutDashboard,
  ListTodo,
  Loader2,
  Menu,
  MoreHorizontal,
  Plus,
  RefreshCcw,
  Settings,
  Upload,
  WalletCards,
  X
} from "lucide-react";
import { useTheme } from "next-themes";

import { DataControls } from "@/components/layout/data-controls";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { useI18n } from "@/lib/i18n";
import { getStoredSetting } from "@/lib/storage/index";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { storage } from "@/lib/storage";
import { useAsyncAction } from "@/lib/use-async-action";

const SUBSCRIPTIONS_SETTING_KEY = "taskmoney.subscriptions.enabled";
type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
};

function useNavigationItems() {
  const { t } = useI18n();
  const [subscriptionsEnabled, setSubscriptionsEnabled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function readSetting() {
      const value = await getStoredSetting(SUBSCRIPTIONS_SETTING_KEY);
      if (!cancelled) setSubscriptionsEnabled(value === "true");
    }
    readSetting();
    window.addEventListener("taskmoney-settings-updated", readSetting);
    return () => {
      cancelled = true;
      window.removeEventListener("taskmoney-settings-updated", readSetting);
    };
  }, []);

  return useMemo<NavItem[]>(() => [
    { href: "/dashboard", label: t.nav.dashboard, icon: LayoutDashboard },
    { href: "/tasks", label: t.nav.tasks, icon: ListTodo },
    { href: "/finances", label: t.nav.finances, icon: WalletCards },
    { href: "/goals", label: t.nav.goals, icon: Flag },
    { href: "/debts", label: t.nav.debts, icon: BadgeDollarSign },
    { href: "/assets", label: t.nav.assets, icon: CandlestickChart },
    ...(subscriptionsEnabled ? [{ href: "/subscriptions", label: t.nav.subscriptions, icon: CreditCard }] : []),
    { href: "/settings", label: t.nav.settings, icon: Settings }
  ], [subscriptionsEnabled, t.nav.assets, t.nav.dashboard, t.nav.debts, t.nav.finances, t.nav.goals, t.nav.settings, t.nav.subscriptions, t.nav.tasks]);
}

function Sidebar({
  navItems,
  onNavigate,
  showOfflineCard = true
}: {
  navItems: NavItem[];
  onNavigate?: () => void;
  showOfflineCard?: boolean;
}) {
  const pathname = usePathname();
  const { t } = useI18n();

  return (
    <div className="flex h-full flex-col">
      <Link href="/dashboard" className="mb-6 flex items-center gap-3" onClick={onNavigate}>
        <span
          aria-hidden="true"
          className="h-10 w-10 rounded-md bg-cover bg-center"
          style={{ backgroundImage: "url('/icon-32.png')" }}
        />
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
                "flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium text-muted-foreground transition-all duration-200 hover:bg-muted hover:text-foreground active:scale-[0.99]",
                active && "bg-primary text-primary-foreground shadow-sm hover:bg-primary hover:text-primary-foreground"
              )}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      {showOfflineCard ? (
        <div className="mt-auto rounded-lg border bg-card p-3">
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
      ) : null}
    </div>
  );
}

function MobileActions() {
  const [open, setOpen] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const { t } = useI18n();
  const toast = useToast();
  const rateAction = useAsyncAction<unknown>();

  async function refreshRates() {
    await rateAction.run(async () => {
      await storage.currency.refreshRates();
      toast.success(t.feedback.ratesUpdated);
    }).catch(() => toast.error(t.controls.actionFailed));
  }

  return (
    <div className="relative md:hidden">
      <Button variant="outline" size="icon" title={t.controls.actions} onClick={() => setOpen((current) => !current)}>
        <MoreHorizontal className="h-5 w-5" />
      </Button>
      {open ? (
        <>
          <button
            aria-label={t.common.close}
            className="fixed inset-0 z-40 cursor-default bg-background/45"
            type="button"
            onClick={() => setOpen(false)}
          />
          <div className="fixed right-3 top-16 z-[70] w-[calc(100vw-1.5rem)] max-w-72 overflow-hidden rounded-lg border bg-card p-1 shadow-2xl animate-in fade-in slide-in-from-top-2 duration-150">
            <Link
              href="/finances/import"
              className="flex h-10 items-center gap-2 rounded-md px-3 text-sm hover:bg-muted"
              onClick={() => setOpen(false)}
            >
              <Upload className="h-4 w-4" />
              {t.controls.importCenter}
            </Link>
            <button
              className="flex h-10 w-full items-center gap-2 rounded-md px-3 text-left text-sm hover:bg-muted disabled:opacity-60"
              type="button"
              disabled={rateAction.loading}
              onClick={refreshRates}
            >
              {rateAction.loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCcw className="h-4 w-4" />}
              {rateAction.loading ? t.feedback.updating : t.controls.updateRates}
            </button>
            <Link
              href="/settings"
              className="flex h-10 items-center gap-2 rounded-md px-3 text-sm hover:bg-muted"
              onClick={() => setOpen(false)}
            >
              <Settings className="h-4 w-4" />
              {t.nav.settings}
            </Link>
            <button
              className="flex h-10 w-full items-center gap-2 rounded-md px-3 text-left text-sm hover:bg-muted"
              type="button"
              onClick={() => {
                setTheme(resolvedTheme === "dark" ? "light" : "dark");
                setOpen(false);
              }}
            >
              <span className="flex h-4 w-4 items-center justify-center">◐</span>
              {resolvedTheme === "dark" ? t.theme.light : t.theme.dark}
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}

function FloatingAddTransactionButton() {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useI18n();
  const normalizedPathname = pathname.replace(/\/$/, "") || "/";
  const visible = normalizedPathname === "/" || normalizedPathname === "/dashboard" || normalizedPathname === "/finances";

  function openAddTransaction() {
    if (normalizedPathname === "/finances") {
      window.dispatchEvent(new Event("taskmoney-open-add-transaction"));
      return;
    }
    router.push("/finances?add=transaction");
  }

  if (!visible) return null;

  return (
    <Button
      className="mobile-fab fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] right-4 z-[80] h-14 w-14 rounded-full p-0 shadow-2xl md:hidden"
      title={t.finances.addTransaction}
      aria-label={t.finances.addTransaction}
      onClick={openAddTransaction}
    >
      <Plus className="h-6 w-6" />
    </Button>
  );
}

export function ProtectedShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const { t } = useI18n();
  const navItems = useNavigationItems();

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed left-0 top-0 hidden h-screen w-64 border-r bg-card p-5 lg:block">
        <Sidebar navItems={navItems} />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm lg:hidden" onClick={() => setMobileOpen(false)}>
          <div className="h-dvh w-80 max-w-[85vw] overflow-y-auto border-r bg-card p-5 shadow-lg animate-in slide-in-from-left-4 duration-200" onClick={(event) => event.stopPropagation()}>
            <div className="mb-5 flex justify-end">
              <Button variant="ghost" size="icon" title={t.app.closeMenu} onClick={() => setMobileOpen(false)}>
                <X className="h-5 w-5" />
              </Button>
            </div>
            <Sidebar navItems={navItems} showOfflineCard={false} onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      ) : null}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 border-b bg-background/90 px-3 py-2 backdrop-blur sm:px-4 md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button variant="outline" size="icon" title={t.app.openMenu} className="shrink-0 lg:hidden" onClick={() => setMobileOpen(true)}>
              <Menu className="h-5 w-5" />
            </Button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold md:hidden">TaskMoney</p>
              <p className="hidden text-sm font-semibold md:block">{t.app.workspace}</p>
              <p className="hidden text-xs text-muted-foreground md:block">{t.app.workspaceSubtitle}</p>
            </div>
          </div>
          <div className="hidden items-center justify-end gap-2 md:flex">
            <DataControls />
            <ThemeToggle />
          </div>
          <MobileActions />
        </header>
        <main className="px-3 py-4 pb-5 sm:px-4 md:px-6">
          <div key={pathname} className="page-transition">
            {children}
          </div>
        </main>
        <FloatingAddTransactionButton />
      </div>
    </div>
  );
}
