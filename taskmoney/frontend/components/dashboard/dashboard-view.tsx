"use client";

import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Wallet
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

import {
  CHART_LABEL_MODE_SETTING_KEY,
  LabeledDonutChart,
  normalizeChartLabelMode,
  type ChartLabelMode,
  type DonutChartItem
} from "@/components/charts/labeled-donut-chart";
import { MetricCard } from "@/components/dashboard/metric-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import { categoryDisplayColor } from "@/lib/category-colors";
import { useI18n } from "@/lib/i18n";
import { getStoredSetting } from "@/lib/storage/index";
import type { CategoryAmount, DashboardSummary, NetWorthSummary } from "@/lib/types";
import { formatMoney, toNumber } from "@/lib/utils";

const SUBSCRIPTIONS_SETTING_KEY = "taskmoney.subscriptions.enabled";

function EmptyState({ label }: { label: string }) {
  return <div className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">{label}</div>;
}

function buildCategoryDonut(
  items: CategoryAmount[],
  type: "income" | "expense",
  labels: { other: string; uncategorized: string }
): DonutChartItem[] {
  const normalized = items
    .map((item) => ({
      name:
        item.category_name === "__uncategorized__" || item.category_name === "Без категории"
          ? labels.uncategorized
          : item.category_name,
      value: toNumber(item.amount),
      color: categoryDisplayColor({
        name: item.category_name ?? labels.uncategorized,
        type,
        color: item.color
      })
    }))
    .filter((item) => item.value > 0)
    .sort((first, second) => second.value - first.value);

  const visible = normalized.slice(0, 8);
  const rest = normalized.slice(8);
  if (!rest.length) return visible;

  return [
    ...visible,
    {
      name: labels.other,
      value: rest.reduce((sum, item) => sum + item.value, 0),
      color: "#71717a"
    }
  ];
}

export function DashboardView() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [assetSummary, setAssetSummary] = useState<NetWorthSummary | null>(null);
  const [subscriptionsEnabled, setSubscriptionsEnabled] = useState(false);
  const [chartLabelMode, setChartLabelMode] = useState<ChartLabelMode>("off");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const { dateLocale, moneyLocale, t } = useI18n();

  useEffect(() => {
    Promise.all([
      api.dashboard.summary(),
      api.assets.summary(),
      getStoredSetting(SUBSCRIPTIONS_SETTING_KEY),
      getStoredSetting(CHART_LABEL_MODE_SETTING_KEY)
    ])
      .then(([nextSummary, nextAssetSummary, subscriptions, labelMode]) => {
        setSummary(nextSummary);
        setAssetSummary(nextAssetSummary);
        setSubscriptionsEnabled(subscriptions === "true");
        setChartLabelMode(normalizeChartLabelMode(labelMode));
      })
      .catch(() => setError(t.dashboard.error))
      .finally(() => setLoading(false));
  }, [t.dashboard.error]);

  const dailyExpenses = useMemo(
    () =>
      summary?.daily_expenses_chart.map((point) => ({
        date: format(new Date(point.date), t.common.dateShort, { locale: dateLocale }),
        amount: toNumber(point.amount)
      })) ?? [],
    [dateLocale, summary, t.common.dateShort]
  );

  const expenseCategoryPie = useMemo(
    () =>
      buildCategoryDonut(summary?.expense_by_category ?? [], "expense", {
        other: t.finances.uncategorizedColumn,
        uncategorized: t.finances.uncategorized
      }),
    [summary, t.finances.uncategorized, t.finances.uncategorizedColumn]
  );

  const incomeCategoryPie = useMemo(
    () =>
      buildCategoryDonut(summary?.income_by_category ?? [], "income", {
        other: t.finances.uncategorizedColumn,
        uncategorized: t.finances.uncategorized
      }),
    [summary, t.finances.uncategorized, t.finances.uncategorizedColumn]
  );

  if (loading) {
    return <div className="rounded-lg border bg-card p-6 text-sm text-muted-foreground">{t.dashboard.loading}</div>;
  }

  if (error || !summary) {
    return <div className="rounded-lg border bg-card p-6 text-sm text-destructive">{error || t.dashboard.noData}</div>;
  }

  const displayCurrency = summary.display_currency;
  const rateLabel = summary.exchange_rate_date ? `${t.dashboard.cbr} ${summary.exchange_rate_date}` : t.dashboard.fallbackRates;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-normal">{t.dashboard.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.dashboard.subtitle}</p>
        </div>
        <Badge variant="secondary">
          {displayCurrency} · {rateLabel}
        </Badge>
      </div>

      <section className="grid dashboard-grid gap-3">
        <MetricCard
          title={t.dashboard.netWorth}
          value={formatMoney(assetSummary?.total_net_worth ?? summary.total_net_worth ?? 0, displayCurrency, moneyLocale)}
          icon={Wallet}
          tone="default"
          caption={t.dashboard.netWorthCaption}
        />
        <MetricCard
          title={t.dashboard.income}
          value={formatMoney(summary.total_income_current_month, displayCurrency, moneyLocale)}
          icon={ArrowUpRight}
          tone="success"
          caption={t.dashboard.incomeCaption}
        />
        <MetricCard
          title={t.dashboard.expenses}
          value={formatMoney(summary.total_expense_current_month, displayCurrency, moneyLocale)}
          icon={ArrowDownRight}
          tone="danger"
          caption={t.dashboard.expensesCaption}
        />
        <MetricCard
          className="hidden md:block"
          title={t.dashboard.cryptoValue}
          value={formatMoney(assetSummary?.crypto_total ?? 0, displayCurrency, moneyLocale)}
          icon={Wallet}
          tone="default"
          caption={t.dashboard.cryptoValueCaption}
        />
      </section>

      <details className="rounded-lg border bg-card md:hidden">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">{t.dashboard.showCharts}</summary>
        <div className="grid gap-4 border-t p-3">
          <Card className="border-0 bg-background/40 shadow-none">
            <CardContent className="h-52 p-2">
              {dailyExpenses.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailyExpenses}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis dataKey="date" tickLine={false} axisLine={false} fontSize={10} />
                    <YAxis tickLine={false} axisLine={false} fontSize={10} />
                    <Tooltip formatter={(value) => formatMoney(Number(value), displayCurrency, moneyLocale)} />
                    <Area type="monotone" dataKey="amount" stroke="#737373" fill="#737373" fillOpacity={0.16} />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <EmptyState label={t.dashboard.noExpensesThisMonth} />
              )}
            </CardContent>
          </Card>
          <Card className="border-0 bg-background/40 shadow-none">
            <CardHeader className="p-3 pb-0">
              <CardTitle className="text-sm">{t.dashboard.expenseCategories}</CardTitle>
            </CardHeader>
            <CardContent className={chartLabelMode === "off" ? "h-56 p-2" : "h-72 p-2"}>
              {expenseCategoryPie.length ? (
                <LabeledDonutChart
                  currency={displayCurrency}
                  data={expenseCategoryPie}
                  labelMode={chartLabelMode}
                  locale={moneyLocale}
                />
              ) : (
                <EmptyState label={t.dashboard.noCategoryData} />
              )}
            </CardContent>
          </Card>
        </div>
      </details>

      <details open className="hidden rounded-lg border bg-card md:block">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">{t.dashboard.dailyExpenses}</summary>
        <div className="grid gap-4 border-t p-4 xl:grid-cols-[1.35fr_0.65fr]">
        <Card className="border-0 bg-background/40 shadow-none">
          <CardContent className="h-64 p-3">
            {dailyExpenses.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyExpenses}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="date" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis tickLine={false} axisLine={false} fontSize={12} />
                  <Tooltip formatter={(value) => formatMoney(Number(value), displayCurrency, moneyLocale)} />
                  <Area type="monotone" dataKey="amount" stroke="#737373" fill="#737373" fillOpacity={0.16} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState label={t.dashboard.noExpensesThisMonth} />
            )}
          </CardContent>
        </Card>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-1">
          <Card className="border-0 bg-background/40 shadow-none">
            <CardHeader className="p-3 pb-0">
              <CardTitle className="text-sm">{t.dashboard.expenseCategories}</CardTitle>
            </CardHeader>
            <CardContent className={chartLabelMode === "off" ? "h-64 p-3" : "h-80 p-3"}>
              {expenseCategoryPie.length ? (
                <LabeledDonutChart
                  currency={displayCurrency}
                  data={expenseCategoryPie}
                  labelMode={chartLabelMode}
                  locale={moneyLocale}
                />
              ) : (
                <EmptyState label={t.dashboard.noCategoryData} />
              )}
            </CardContent>
          </Card>

          <Card className="border-0 bg-background/40 shadow-none">
            <CardHeader className="p-3 pb-0">
              <CardTitle className="text-sm">{t.dashboard.incomeCategories}</CardTitle>
            </CardHeader>
            <CardContent className={chartLabelMode === "off" ? "h-64 p-3" : "h-80 p-3"}>
              {incomeCategoryPie.length ? (
                <LabeledDonutChart
                  currency={displayCurrency}
                  data={incomeCategoryPie}
                  labelMode={chartLabelMode}
                  locale={moneyLocale}
                />
              ) : (
                <EmptyState label={t.dashboard.noCategoryData} />
              )}
            </CardContent>
          </Card>
        </div>
        </div>
      </details>

      <details className="rounded-lg border bg-card">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">{t.dashboard.moreDetails}</summary>
      <section className="grid gap-4 border-t p-4 xl:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>{t.dashboard.upcomingTasks}</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {summary.upcoming_tasks.length ? (
              <div className="space-y-3">
                {summary.upcoming_tasks.map((task) => (
                  <div key={task.id} className="flex items-center justify-between rounded-lg border p-3">
                    <div>
                      <p className="text-sm font-medium">{task.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {task.due_date
                          ? format(new Date(task.due_date), t.common.dateTime, { locale: dateLocale })
                          : t.common.noDueDate}
                      </p>
                    </div>
                    <Badge variant={task.priority === "urgent" ? "danger" : "outline"}>
                      {t.labels.taskPriority[task.priority]}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState label={t.dashboard.noUpcomingTasks} />
            )}
          </CardContent>
        </Card>

        {subscriptionsEnabled ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>{t.dashboard.upcomingSubscriptions}</CardTitle>
            <CalendarClock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {summary.upcoming_subscriptions.length ? (
              <div className="space-y-3">
                {summary.upcoming_subscriptions.map((subscription) => (
                  <div key={subscription.id} className="flex items-center justify-between rounded-lg border p-3">
                    <div>
                      <p className="text-sm font-medium">{subscription.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {format(new Date(subscription.next_payment_date), t.common.dateShort, { locale: dateLocale })} ·{" "}
                        {t.labels.billingPeriod[subscription.billing_period]}
                      </p>
                    </div>
                    <span className="text-sm font-semibold">{formatMoney(subscription.amount, "RUB", moneyLocale)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState label={t.dashboard.noUpcomingPayments} />
            )}
          </CardContent>
        </Card>
        ) : null}
      </section>
      </details>
    </div>
  );
}
