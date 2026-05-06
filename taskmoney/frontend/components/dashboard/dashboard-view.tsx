"use client";

import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Repeat2,
  Wallet
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

import { MetricCard } from "@/components/dashboard/metric-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { DashboardSummary } from "@/lib/types";
import { formatMoney, toNumber } from "@/lib/utils";

function EmptyState({ label }: { label: string }) {
  return <div className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">{label}</div>;
}

export function DashboardView() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const { dateLocale, moneyLocale, t } = useI18n();

  useEffect(() => {
    api.dashboard
      .summary()
      .then(setSummary)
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

  const categoryPie = useMemo(
    () =>
      summary?.expense_by_category.map((item) => ({
        name:
          item.category_name === "__uncategorized__" || item.category_name === "Без категории"
            ? t.finances.uncategorized
            : item.category_name,
        value: toNumber(item.amount),
        color: item.color
      })) ?? [],
    [summary, t.finances.uncategorized]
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

      <section className="grid dashboard-grid gap-4">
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
          title={t.dashboard.balance}
          value={formatMoney(summary.balance_current_month, displayCurrency, moneyLocale)}
          icon={Wallet}
          tone={toNumber(summary.balance_current_month) >= 0 ? "default" : "danger"}
          caption={t.dashboard.balanceCaption}
        />
        <MetricCard
          title={t.dashboard.netWorth}
          value={formatMoney(summary.total_net_worth ?? 0, displayCurrency, moneyLocale)}
          icon={Wallet}
          tone="default"
          caption={t.dashboard.netWorthCaption}
        />
        <MetricCard
          title={t.dashboard.transfers}
          value={formatMoney(summary.total_transfers_current_month ?? 0, displayCurrency, moneyLocale)}
          icon={Repeat2}
          tone="default"
          caption={t.dashboard.transfersCaption}
        />
        <MetricCard
          title={t.dashboard.overdue}
          value={String(summary.overdue_tasks.length)}
          icon={AlertTriangle}
          tone={summary.overdue_tasks.length ? "warning" : "success"}
          caption={t.dashboard.overdueCaption}
        />
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.35fr_0.65fr]">
        <Card>
          <CardHeader>
            <CardTitle>{t.dashboard.dailyExpenses}</CardTitle>
          </CardHeader>
          <CardContent className="h-80">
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

        <Card>
          <CardHeader>
            <CardTitle>{t.dashboard.expenseCategories}</CardTitle>
          </CardHeader>
          <CardContent className="h-80">
            {categoryPie.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={categoryPie} dataKey="value" nameKey="name" innerRadius={58} outerRadius={90} paddingAngle={3}>
                    {categoryPie.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => formatMoney(Number(value), displayCurrency, moneyLocale)} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState label={t.dashboard.noCategoryData} />
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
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
      </section>
    </div>
  );
}
