import type { LucideIcon } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function MetricCard({
  title,
  value,
  icon: Icon,
  tone = "default",
  caption,
  className
}: {
  title: string;
  value: string;
  icon: LucideIcon;
  tone?: "default" | "success" | "danger" | "warning";
  caption?: string;
  className?: string;
}) {
  const toneClass = {
    default: "text-neutral-900 dark:text-neutral-100",
    success: "text-emerald-600 dark:text-emerald-300",
    danger: "text-rose-600 dark:text-rose-300",
    warning: "text-amber-600 dark:text-amber-300"
  }[tone];

  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        <Icon className={cn("h-4 w-4", toneClass)} />
      </CardHeader>
      <CardContent>
        <div className={cn("text-2xl font-semibold", toneClass)}>{value}</div>
        {caption ? <p className="mt-1 text-xs text-muted-foreground">{caption}</p> : null}
      </CardContent>
    </Card>
  );
}
