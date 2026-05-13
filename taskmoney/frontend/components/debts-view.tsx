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
        <CardHeader className="p-3 md:p-6">
          <CardTitle className="text-base md:text-lg">{title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 p-3 pt-0 md:space-y-3 md:p-6 md:pt-0">
          {items.length ? (
            items.map((debt) => (
              <div key={debt.id} className="rounded-md border bg-card/70 p-2.5 md:p-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                  <div className="min-w-0">
                    <p className="font-medium">{debt.person_name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground md:text-sm">
                      {debt.due_date ? format(new Date(debt.due_date), t.common.dateFull, { locale: dateLocale }) : t.common.noDueDate}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="whitespace-nowrap text-sm font-semibold md:text-base">{formatMoney(debt.amount, "RUB", moneyLocale)}</p>
                    <Badge className="mt-1 px-1.5 text-[10px] md:text-xs" variant={debt.status === "active" ? "warning" : "success"}>
                      {t.labels.debtStatus[debt.status]}
                    </Badge>
                  </div>
                </div>
                {debt.description ? <p className="mt-1 truncate text-xs text-muted-foreground md:mt-3 md:text-sm">{debt.description}</p> : null}
                <div className="mt-2 flex justify-end gap-1 md:mt-4 md:gap-2">
                  {debt.status === "active" ? (
                    <Button className="h-8 px-2 text-xs md:h-9 md:px-3 md:text-sm" variant="outline" size="sm" onClick={() => closeDebt(debt)}>
                      <Check className="h-4 w-4" />
                      {t.debts.close}
                    </Button>
                  ) : null}
                  <Button className="h-8 w-8 md:h-9 md:w-9" variant="ghost" size="icon" title={t.debts.deleteDebt} onClick={() => deleteDebt(debt.id)}>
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
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
        <div>
          <h1 className="text-xl font-semibold tracking-normal md:text-2xl">{t.debts.title}</h1>
          <p className="mt-1 hidden text-sm text-muted-foreground md:block">{t.debts.subtitle}</p>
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

      <section className="grid grid-cols-2 gap-3 md:gap-4">
        <Card>
          <CardHeader className="p-3 md:p-6">
            <CardTitle className="text-sm text-muted-foreground">{t.debts.owedToMe}</CardTitle>
          </CardHeader>
          <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
            <p className="text-lg font-semibold text-emerald-600 md:text-2xl">{formatMoney(totals.owesMe, "RUB", moneyLocale)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-3 md:p-6">
            <CardTitle className="text-sm text-muted-foreground">{t.debts.iOwe}</CardTitle>
          </CardHeader>
          <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
            <p className="text-lg font-semibold text-rose-600 md:text-2xl">{formatMoney(totals.iOwe, "RUB", moneyLocale)}</p>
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
