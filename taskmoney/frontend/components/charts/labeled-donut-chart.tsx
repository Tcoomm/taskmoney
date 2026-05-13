"use client";

import { useMemo } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import type { CurrencyCode } from "@/lib/types";
import { formatMoney } from "@/lib/utils";

export const CHART_LABEL_MODE_SETTING_KEY = "taskmoney.charts.labelMode";
export const CHART_LABEL_MODES = ["off", "category_percent", "category_percent_amount"] as const;

export type ChartLabelMode = (typeof CHART_LABEL_MODES)[number];

export type DonutChartItem = {
  color: string;
  name: string;
  value: number;
};

type DonutLabelProps = {
  cx?: number | string;
  cy?: number | string;
  index?: number;
  midAngle?: number;
  name?: string;
  outerRadius?: number | string;
  percent?: number;
  value?: number | string;
};

type LabeledDonutChartProps = {
  currency: CurrencyCode;
  data: DonutChartItem[];
  labelMode: ChartLabelMode;
  locale: string;
  maxLabels?: number;
  minLabelPercent?: number;
};

const RADIAN = Math.PI / 180;

export function normalizeChartLabelMode(value: string | null | undefined): ChartLabelMode {
  return CHART_LABEL_MODES.includes(value as ChartLabelMode) ? (value as ChartLabelMode) : "off";
}

function formatPercent(value: number, locale: string) {
  const percent = value * 100;
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: percent >= 10 ? 0 : 1,
    minimumFractionDigits: percent >= 10 ? 0 : 1
  }).format(percent);
}

function trimLabel(value: string) {
  return value.length > 22 ? `${value.slice(0, 20)}...` : value;
}

export function LabeledDonutChart({
  currency,
  data,
  labelMode,
  locale,
  maxLabels = 5,
  minLabelPercent = 3
}: LabeledDonutChartProps) {
  const chartData = useMemo(() => data.filter((item) => Number.isFinite(item.value) && item.value > 0), [data]);
  const total = useMemo(() => chartData.reduce((sum, item) => sum + item.value, 0), [chartData]);

  const labelIndexes = useMemo(() => {
    if (labelMode === "off" || !total) return new Set<number>();
    return new Set(
      chartData
        .map((item, index) => ({ index, percent: item.value / total, value: item.value }))
        .sort((first, second) => second.value - first.value)
        .filter((item) => item.percent * 100 >= minLabelPercent)
        .slice(0, maxLabels)
        .map((item) => item.index)
    );
  }, [chartData, labelMode, maxLabels, minLabelPercent, total]);

  function renderLabel(props: DonutLabelProps) {
    const index = typeof props.index === "number" ? props.index : -1;
    if (labelMode === "off" || !labelIndexes.has(index)) return null;

    const cx = Number(props.cx);
    const cy = Number(props.cy);
    const outerRadius = Number(props.outerRadius);
    const midAngle = Number(props.midAngle);
    const percent = Number(props.percent ?? 0);
    const value = Number(props.value ?? 0);
    if (![cx, cy, outerRadius, midAngle, percent, value].every(Number.isFinite)) return null;

    const sin = Math.sin(-RADIAN * midAngle);
    const cos = Math.cos(-RADIAN * midAngle);
    const startX = cx + (outerRadius + 4) * cos;
    const startY = cy + (outerRadius + 4) * sin;
    const midX = cx + (outerRadius + 18) * cos;
    const midY = cy + (outerRadius + 18) * sin;
    const isRight = cos >= 0;
    const endX = cx + (isRight ? outerRadius + 58 : -outerRadius - 58);
    const lineEndX = endX + (isRight ? -6 : 6);
    const textAnchor = isRight ? "start" : "end";
    const category = trimLabel(String(props.name ?? ""));
    const percentage = `${formatPercent(percent, locale)}%`;
    const amount = labelMode === "category_percent_amount" ? formatMoney(value, currency, locale) : "";

    return (
      <g>
        <path
          d={`M${startX},${startY} L${midX},${midY} L${lineEndX},${midY}`}
          fill="none"
          stroke="hsl(var(--border))"
          strokeOpacity={0.8}
          strokeWidth={1}
        />
        <text
          x={endX}
          y={midY - (amount ? 3 : 0)}
          fill="hsl(var(--muted-foreground))"
          fontSize={11}
          fontWeight={600}
          textAnchor={textAnchor}
        >
          {category} {percentage}
        </text>
        {amount ? (
          <text x={endX} y={midY + 11} fill="hsl(var(--muted-foreground))" fontSize={10} textAnchor={textAnchor}>
            {amount}
          </text>
        ) : null}
      </g>
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart margin={labelMode === "off" ? { top: 4, right: 4, bottom: 4, left: 4 } : { top: 26, right: 82, bottom: 26, left: 82 }}>
        <Pie
          data={chartData}
          dataKey="value"
          endAngle={-270}
          innerRadius={labelMode === "off" ? 58 : 50}
          isAnimationActive={false}
          label={renderLabel}
          labelLine={false}
          minAngle={2}
          nameKey="name"
          outerRadius={labelMode === "off" ? 90 : 78}
          paddingAngle={1}
          startAngle={90}
          stroke="hsl(var(--card))"
          strokeWidth={2}
        >
          {chartData.map((entry, index) => (
            <Cell key={`${entry.name}-${index}`} fill={entry.color} />
          ))}
        </Pie>
        <Tooltip
          formatter={(value) => formatMoney(Number(value), currency, locale)}
          contentStyle={{
            backgroundColor: "hsl(var(--card))",
            border: "1px solid hsl(var(--border))",
            borderRadius: 8,
            color: "hsl(var(--foreground))"
          }}
          itemStyle={{ color: "hsl(var(--foreground))" }}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}
