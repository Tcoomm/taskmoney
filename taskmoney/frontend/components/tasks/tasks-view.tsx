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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { Task, TaskPriority, TaskStatus } from "@/lib/types";

const statuses: (TaskStatus | "all")[] = ["all", "todo", "in_progress", "done", "cancelled"];
const priorities: (TaskPriority | "all")[] = ["all", "low", "medium", "high", "urgent"];

function priorityVariant(priority: TaskPriority) {
  if (priority === "urgent") return "danger" as const;
  if (priority === "high") return "warning" as const;
  if (priority === "medium") return "secondary" as const;
  return "outline" as const;
}

export function TasksView() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [status, setStatus] = useState<TaskStatus | "all">("all");
  const [priority, setPriority] = useState<TaskPriority | "all">("all");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const { dateLocale, t } = useI18n();
  const [form, setForm] = useState({
    title: "",
    description: "",
    status: "todo" as TaskStatus,
    priority: "medium" as TaskPriority,
    due_date: ""
  });

  const activeCount = useMemo(
    () => tasks.filter((task) => !["done", "cancelled"].includes(task.status)).length,
    [tasks]
  );

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      setTasks(await api.tasks.list({ status, priority }));
      setError("");
    } catch (err) {
      setError(t.tasks.loadError);
    } finally {
      setLoading(false);
    }
  }, [priority, status, t.tasks.loadError]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.tasks.create({
        title: form.title,
        description: form.description || null,
        status: form.status,
        priority: form.priority,
        due_date: form.due_date ? new Date(form.due_date).toISOString() : null
      });
      setOpen(false);
      setForm({ title: "", description: "", status: "todo", priority: "medium", due_date: "" });
      await loadTasks();
    } catch (err) {
      setError(t.tasks.createError);
    }
  }

  async function updateStatus(task: Task, nextStatus: TaskStatus) {
    const updated = await api.tasks.update(task.id, { status: nextStatus });
    setTasks((current) => current.map((item) => (item.id === task.id ? updated : item)));
  }

  async function deleteTask(id: number) {
    await api.tasks.delete(id);
    setTasks((current) => current.filter((task) => task.id !== id));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-normal">{t.tasks.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.tasks.activeCount(activeCount)}</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4" />
              {t.tasks.newTask}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t.tasks.createTitle}</DialogTitle>
              <DialogDescription>{t.tasks.createDescription}</DialogDescription>
            </DialogHeader>
            <form className="space-y-4" onSubmit={createTask}>
              <div className="space-y-2">
                <Label htmlFor="title">{t.tasks.formTitle}</Label>
                <Input id="title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">{t.tasks.description}</Label>
                <Textarea
                  id="description"
                  value={form.description}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label>{t.tasks.status}</Label>
                  <select
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                    value={form.status}
                    onChange={(event) => setForm({ ...form, status: event.target.value as TaskStatus })}
                  >
                    {statuses.filter((item) => item !== "all").map((item) => (
                      <option key={item} value={item}>
                        {t.labels.taskStatus[item]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>{t.tasks.priority}</Label>
                  <select
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                    value={form.priority}
                    onChange={(event) => setForm({ ...form, priority: event.target.value as TaskPriority })}
                  >
                    {priorities.filter((item) => item !== "all").map((item) => (
                      <option key={item} value={item}>
                        {t.labels.taskPriority[item]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="due_date">{t.tasks.dueDate}</Label>
                  <Input
                    id="due_date"
                    type="datetime-local"
                    value={form.due_date}
                    onChange={(event) => setForm({ ...form, due_date: event.target.value })}
                  />
                </div>
              </div>
              <Button type="submit" className="w-full">
                <Plus className="h-4 w-4" />
                {t.tasks.create}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <CardTitle>{t.tasks.taskList}</CardTitle>
          <div className="flex flex-col gap-2 sm:flex-row">
            <select className="h-10 rounded-md border bg-background px-3 text-sm" value={status} onChange={(event) => setStatus(event.target.value as TaskStatus | "all")}>
              {statuses.map((item) => (
                <option key={item} value={item}>
                  {t.labels.taskStatus[item]}
                </option>
              ))}
            </select>
            <select className="h-10 rounded-md border bg-background px-3 text-sm" value={priority} onChange={(event) => setPriority(event.target.value as TaskPriority | "all")}>
              {priorities.map((item) => (
                <option key={item} value={item}>
                  {t.labels.taskPriority[item]}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>
        <CardContent>
          {error ? <p className="mb-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}
          {loading ? (
            <p className="text-sm text-muted-foreground">{t.tasks.loading}</p>
          ) : tasks.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.tasks.tableTask}</TableHead>
                  <TableHead>{t.tasks.tableStatus}</TableHead>
                  <TableHead>{t.tasks.tablePriority}</TableHead>
                  <TableHead>{t.tasks.tableDue}</TableHead>
                  <TableHead className="w-16"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tasks.map((task) => (
                  <TableRow key={task.id}>
                    <TableCell>
                      <p className="font-medium">{task.title}</p>
                      {task.description ? <p className="mt-1 text-xs text-muted-foreground">{task.description}</p> : null}
                    </TableCell>
                    <TableCell>
                      <select
                        className="h-9 rounded-md border bg-background px-2 text-xs"
                        value={task.status}
                        onChange={(event) => updateStatus(task, event.target.value as TaskStatus)}
                      >
                        {statuses.filter((item) => item !== "all").map((item) => (
                          <option key={item} value={item}>
                            {t.labels.taskStatus[item]}
                          </option>
                        ))}
                      </select>
                    </TableCell>
                    <TableCell>
                      <Badge variant={priorityVariant(task.priority)}>{t.labels.taskPriority[task.priority]}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {task.due_date ? format(new Date(task.due_date), t.common.dateTime, { locale: dateLocale }) : t.common.noDate}
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" title={t.tasks.deleteTask} onClick={() => deleteTask(task.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
              {t.tasks.noMatches}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
