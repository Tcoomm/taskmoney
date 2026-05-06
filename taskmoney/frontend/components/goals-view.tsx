"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { Plus, Trash2 } from "lucide-react";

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
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { Goal } from "@/lib/types";
import { formatMoney, toNumber } from "@/lib/utils";

export function GoalsView() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [progressInputs, setProgressInputs] = useState<Record<number, string>>({});
  const { dateLocale, moneyLocale, t } = useI18n();
  const [form, setForm] = useState({
    title: "",
    target_amount: "",
    current_amount: "0",
    deadline: "",
    description: ""
  });

  const loadGoals = useCallback(async () => {
    setLoading(true);
    try {
      setGoals(await api.goals.list());
      setError("");
    } catch (err) {
      setError(t.goals.loadError);
    } finally {
      setLoading(false);
    }
  }, [t.goals.loadError]);

  useEffect(() => {
    loadGoals();
  }, [loadGoals]);

  const totalProgress = useMemo(() => {
    const target = goals.reduce((sum, goal) => sum + toNumber(goal.target_amount), 0);
    const current = goals.reduce((sum, goal) => sum + toNumber(goal.current_amount), 0);
    return target ? Math.round((current / target) * 100) : 0;
  }, [goals]);

  async function createGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.goals.create({
        title: form.title,
        target_amount: Number(form.target_amount),
        current_amount: Number(form.current_amount || 0),
        deadline: form.deadline || null,
        description: form.description || null
      });
      setOpen(false);
      setForm({ title: "", target_amount: "", current_amount: "0", deadline: "", description: "" });
      await loadGoals();
    } catch (err) {
      setError(t.goals.createError);
    }
  }

  async function addProgress(goal: Goal) {
    const amount = Number(progressInputs[goal.id] || 0);
    if (!amount) return;
    const next = toNumber(goal.current_amount) + amount;
    const updated = await api.goals.update(goal.id, { current_amount: next });
    setGoals((current) => current.map((item) => (item.id === goal.id ? updated : item)));
    setProgressInputs((current) => ({ ...current, [goal.id]: "" }));
  }

  async function deleteGoal(id: number) {
    await api.goals.delete(id);
    setGoals((current) => current.filter((goal) => goal.id !== id));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-normal">{t.goals.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.goals.subtitle}</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4" />
              {t.goals.newGoal}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t.goals.createTitle}</DialogTitle>
              <DialogDescription>{t.goals.createDescription}</DialogDescription>
            </DialogHeader>
            <form className="space-y-4" onSubmit={createGoal}>
              <div className="space-y-2">
                <Label htmlFor="goal-title">{t.goals.formTitle}</Label>
                <Input id="goal-title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required />
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label>{t.goals.target}</Label>
                  <Input type="number" min="0" step="0.01" value={form.target_amount} onChange={(event) => setForm({ ...form, target_amount: event.target.value })} required />
                </div>
                <div className="space-y-2">
                  <Label>{t.goals.current}</Label>
                  <Input type="number" min="0" step="0.01" value={form.current_amount} onChange={(event) => setForm({ ...form, current_amount: event.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>{t.goals.deadline}</Label>
                  <Input type="date" value={form.deadline} onChange={(event) => setForm({ ...form, deadline: event.target.value })} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t.goals.description}</Label>
                <Textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
              </div>
              <Button className="w-full" type="submit">
                <Plus className="h-4 w-4" />
                {t.goals.create}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t.goals.allProgress}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="text-muted-foreground">{t.goals.activeCount(goals.length)}</span>
            <span className="font-medium">{totalProgress}%</span>
          </div>
          <Progress value={totalProgress} />
        </CardContent>
      </Card>

      {error ? <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}
      {loading ? <p className="text-sm text-muted-foreground">{t.goals.loading}</p> : null}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {goals.map((goal) => {
          const current = toNumber(goal.current_amount);
          const target = toNumber(goal.target_amount);
          const percent = target ? Math.round((current / target) * 100) : 0;
          return (
            <Card key={goal.id}>
              <CardHeader className="flex flex-row items-start justify-between">
                <div>
                  <CardTitle>{goal.title}</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {goal.deadline ? format(new Date(goal.deadline), t.common.dateFull, { locale: dateLocale }) : t.common.noDueDate}
                  </p>
                </div>
                <Button variant="ghost" size="icon" title={t.goals.deleteGoal} onClick={() => deleteGoal(goal.id)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <div className="mb-2 flex items-center justify-between text-sm">
                    <span>{formatMoney(current, "RUB", moneyLocale)}</span>
                    <span className="text-muted-foreground">{formatMoney(target, "RUB", moneyLocale)}</span>
                  </div>
                  <Progress value={percent} />
                </div>
                {goal.description ? <p className="text-sm text-muted-foreground">{goal.description}</p> : null}
                <div className="flex gap-2">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder={t.goals.addProgress}
                    value={progressInputs[goal.id] ?? ""}
                    onChange={(event) => setProgressInputs({ ...progressInputs, [goal.id]: event.target.value })}
                  />
                  <Button type="button" onClick={() => addProgress(goal)}>
                    <Plus className="h-4 w-4" />
                    {t.goals.add}
                  </Button>
                </div>
                <Badge variant={percent >= 100 ? "success" : "secondary"}>
                  {Math.min(percent, 100)}% {t.goals.funded}
                </Badge>
              </CardContent>
            </Card>
          );
        })}
      </section>

      {!loading && !goals.length ? (
        <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
          {t.goals.empty}
        </p>
      ) : null}
    </div>
  );
}
