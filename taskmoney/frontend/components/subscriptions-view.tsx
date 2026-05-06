"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { PauseCircle, PlayCircle, Plus, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { BillingPeriod, Subscription } from "@/lib/types";
import { formatMoney, toNumber } from "@/lib/utils";

function monthlyAmount(subscription: Subscription) {
  const amount = toNumber(subscription.amount);
  if (!subscription.is_active) return 0;
  if (subscription.billing_period === "weekly") return amount * 4.33;
  if (subscription.billing_period === "yearly") return amount / 12;
  return amount;
}

export function SubscriptionsView() {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const { dateLocale, moneyLocale, t } = useI18n();
  const [form, setForm] = useState({
    title: "",
    amount: "",
    billing_period: "monthly" as BillingPeriod,
    next_payment_date: new Date().toISOString().slice(0, 10),
    category: ""
  });

  const loadSubscriptions = useCallback(async () => {
    setLoading(true);
    try {
      setSubscriptions(await api.subscriptions.list());
      setError("");
    } catch (err) {
      setError(t.subscriptions.loadError);
    } finally {
      setLoading(false);
    }
  }, [t.subscriptions.loadError]);

  useEffect(() => {
    loadSubscriptions();
  }, [loadSubscriptions]);

  const monthlyTotal = useMemo(
    () => subscriptions.reduce((sum, subscription) => sum + monthlyAmount(subscription), 0),
    [subscriptions]
  );

  async function createSubscription(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.subscriptions.create({
        title: form.title,
        amount: Number(form.amount),
        billing_period: form.billing_period,
        next_payment_date: form.next_payment_date,
        category: form.category || null,
        is_active: true
      });
      setOpen(false);
      setForm({
        title: "",
        amount: "",
        billing_period: "monthly",
        next_payment_date: new Date().toISOString().slice(0, 10),
        category: ""
      });
      await loadSubscriptions();
    } catch (err) {
      setError(t.subscriptions.createError);
    }
  }

  async function toggleSubscription(subscription: Subscription) {
    const updated = await api.subscriptions.update(subscription.id, { is_active: !subscription.is_active });
    setSubscriptions((current) => current.map((item) => (item.id === subscription.id ? updated : item)));
  }

  async function deleteSubscription(id: number) {
    await api.subscriptions.delete(id);
    setSubscriptions((current) => current.filter((subscription) => subscription.id !== id));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-normal">{t.subscriptions.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.subscriptions.subtitle}</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4" />
              {t.subscriptions.newSubscription}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t.subscriptions.addTitle}</DialogTitle>
              <DialogDescription>{t.subscriptions.addDescription}</DialogDescription>
            </DialogHeader>
            <form className="space-y-4" onSubmit={createSubscription}>
              <div className="space-y-2">
                <Label>{t.subscriptions.formTitle}</Label>
                <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required />
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label>{t.subscriptions.amount}</Label>
                  <Input type="number" min="0" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} required />
                </div>
                <div className="space-y-2">
                  <Label>{t.subscriptions.period}</Label>
                  <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.billing_period} onChange={(event) => setForm({ ...form, billing_period: event.target.value as BillingPeriod })}>
                    <option value="monthly">{t.labels.billingPeriod.monthly}</option>
                    <option value="yearly">{t.labels.billingPeriod.yearly}</option>
                    <option value="weekly">{t.labels.billingPeriod.weekly}</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>{t.subscriptions.nextPayment}</Label>
                  <Input type="date" value={form.next_payment_date} onChange={(event) => setForm({ ...form, next_payment_date: event.target.value })} required />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t.subscriptions.category}</Label>
                <Input value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} />
              </div>
              <Button className="w-full" type="submit">
                <Plus className="h-4 w-4" />
                {t.subscriptions.saveSubscription}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <section className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-muted-foreground">{t.subscriptions.monthlyLoad}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-neutral-900 dark:text-neutral-100">
              {formatMoney(monthlyTotal, "RUB", moneyLocale)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-muted-foreground">{t.subscriptions.active}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{subscriptions.filter((item) => item.is_active).length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-muted-foreground">{t.subscriptions.paused}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{subscriptions.filter((item) => !item.is_active).length}</p>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>{t.subscriptions.list}</CardTitle>
        </CardHeader>
        <CardContent>
          {error ? <p className="mb-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}
          {loading ? (
            <p className="text-sm text-muted-foreground">{t.subscriptions.loading}</p>
          ) : subscriptions.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.subscriptions.tableTitle}</TableHead>
                  <TableHead>{t.subscriptions.tablePeriod}</TableHead>
                  <TableHead>{t.subscriptions.tableNextPayment}</TableHead>
                  <TableHead className="text-right">{t.subscriptions.tableAmount}</TableHead>
                  <TableHead>{t.subscriptions.tableStatus}</TableHead>
                  <TableHead className="w-24"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subscriptions.map((subscription) => (
                  <TableRow key={subscription.id}>
                    <TableCell>
                      <p className="font-medium">{subscription.title}</p>
                      {subscription.category ? <p className="mt-1 text-xs text-muted-foreground">{subscription.category}</p> : null}
                    </TableCell>
                    <TableCell>{t.labels.billingPeriod[subscription.billing_period]}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {format(new Date(subscription.next_payment_date), t.common.dateFull, { locale: dateLocale })}
                    </TableCell>
                    <TableCell className="text-right font-semibold">{formatMoney(subscription.amount, "RUB", moneyLocale)}</TableCell>
                    <TableCell>
                      <Badge variant={subscription.is_active ? "success" : "outline"}>
                        {subscription.is_active ? t.subscriptions.activeStatus : t.subscriptions.pausedStatus}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" title={t.subscriptions.toggle} onClick={() => toggleSubscription(subscription)}>
                          {subscription.is_active ? <PauseCircle className="h-4 w-4" /> : <PlayCircle className="h-4 w-4" />}
                        </Button>
                        <Button variant="ghost" size="icon" title={t.subscriptions.deleteSubscription} onClick={() => deleteSubscription(subscription.id)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
              {t.subscriptions.empty}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
