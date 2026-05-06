"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { Check, Plus, Trash2 } from "lucide-react";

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
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { Debt, DebtType } from "@/lib/types";
import { formatMoney, toNumber } from "@/lib/utils";

export function DebtsView() {
  const [debts, setDebts] = useState<Debt[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const { dateLocale, moneyLocale, t } = useI18n();
  const [form, setForm] = useState({
    person_name: "",
    amount: "",
    type: "owes_me" as DebtType,
    due_date: "",
    description: ""
  });

  const loadDebts = useCallback(async () => {
    setLoading(true);
    try {
      setDebts(await api.debts.list());
      setError("");
    } catch (err) {
      setError(t.debts.loadError);
    } finally {
      setLoading(false);
    }
  }, [t.debts.loadError]);

  useEffect(() => {
    loadDebts();
  }, [loadDebts]);

  const totals = useMemo(
    () =>
      debts.reduce(
        (acc, debt) => {
          if (debt.status !== "active") return acc;
          if (debt.type === "owes_me") acc.owesMe += toNumber(debt.amount);
          if (debt.type === "i_owe") acc.iOwe += toNumber(debt.amount);
          return acc;
        },
        { owesMe: 0, iOwe: 0 }
      ),
    [debts]
  );

  async function createDebt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.debts.create({
        person_name: form.person_name,
        amount: Number(form.amount),
        type: form.type,
        due_date: form.due_date || null,
        description: form.description || null
      });
      setOpen(false);
      setForm({ person_name: "", amount: "", type: "owes_me", due_date: "", description: "" });
      await loadDebts();
    } catch (err) {
      setError(t.debts.createError);
    }
  }

  async function closeDebt(debt: Debt) {
    const updated = await api.debts.update(debt.id, { status: "closed" });
    setDebts((current) => current.map((item) => (item.id === debt.id ? updated : item)));
  }

  async function deleteDebt(id: number) {
    await api.debts.delete(id);
    setDebts((current) => current.filter((debt) => debt.id !== id));
  }

  function DebtList({ title, items }: { title: string; items: Debt[] }) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {items.length ? (
            items.map((debt) => (
              <div key={debt.id} className="rounded-lg border p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{debt.person_name}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {debt.due_date ? format(new Date(debt.due_date), t.common.dateFull, { locale: dateLocale }) : t.common.noDueDate}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">{formatMoney(debt.amount, "RUB", moneyLocale)}</p>
                    <Badge variant={debt.status === "active" ? "warning" : "success"}>{t.labels.debtStatus[debt.status]}</Badge>
                  </div>
                </div>
                {debt.description ? <p className="mt-3 text-sm text-muted-foreground">{debt.description}</p> : null}
                <div className="mt-4 flex justify-end gap-2">
                  {debt.status === "active" ? (
                    <Button variant="outline" size="sm" onClick={() => closeDebt(debt)}>
                      <Check className="h-4 w-4" />
                      {t.debts.close}
                    </Button>
                  ) : null}
                  <Button variant="ghost" size="icon" title={t.debts.deleteDebt} onClick={() => deleteDebt(debt.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))
          ) : (
            <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
              {t.debts.empty}
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-normal">{t.debts.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.debts.subtitle}</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4" />
              {t.debts.addDebt}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t.debts.addTitle}</DialogTitle>
              <DialogDescription>{t.debts.addDescription}</DialogDescription>
            </DialogHeader>
            <form className="space-y-4" onSubmit={createDebt}>
              <div className="space-y-2">
                <Label>{t.debts.person}</Label>
                <Input value={form.person_name} onChange={(event) => setForm({ ...form, person_name: event.target.value })} required />
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label>{t.debts.amount}</Label>
                  <Input type="number" min="0" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} required />
                </div>
                <div className="space-y-2">
                  <Label>{t.debts.type}</Label>
                  <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value as DebtType })}>
                    <option value="owes_me">{t.labels.debtType.owes_me}</option>
                    <option value="i_owe">{t.labels.debtType.i_owe}</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>{t.debts.dueDate}</Label>
                  <Input type="date" value={form.due_date} onChange={(event) => setForm({ ...form, due_date: event.target.value })} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t.debts.description}</Label>
                <Textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
              </div>
              <Button className="w-full" type="submit">
                <Plus className="h-4 w-4" />
                {t.debts.saveDebt}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <section className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-muted-foreground">{t.debts.owedToMe}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-emerald-600">{formatMoney(totals.owesMe, "RUB", moneyLocale)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-muted-foreground">{t.debts.iOwe}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-rose-600">{formatMoney(totals.iOwe, "RUB", moneyLocale)}</p>
          </CardContent>
        </Card>
      </section>

      {error ? <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}
      {loading ? <p className="text-sm text-muted-foreground">{t.debts.loading}</p> : null}

      <section className="grid gap-4 xl:grid-cols-2">
        <DebtList title={t.debts.whoOwesMe} items={debts.filter((debt) => debt.type === "owes_me")} />
        <DebtList title={t.debts.whoIOwe} items={debts.filter((debt) => debt.type === "i_owe")} />
      </section>
    </div>
  );
}
