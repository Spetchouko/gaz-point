"use client"

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import type {
  BreakdownRow,
  NewReturningPoint,
  SourcePoint,
  TrafficPoint,
  WeekdayPoint,
  FrequencyPoint,
} from "./types"

export const CHART_COLORS = [
  "#16834a",
  "#1f6fb2",
  "#b45309",
  "#7c3aed",
  "#b42318",
  "#0f766e",
  "#c2410c",
  "#64748b",
]

const AXIS_STYLE = { fontSize: 11, fill: "#64748b" }
const GRID_STYLE = { stroke: "#e2e8f0", strokeDasharray: "3 3" }
const TOOLTIP_STYLE = {
  borderRadius: 10,
  border: "1px solid #e2e8f0",
  boxShadow: "0 8px 24px rgba(15, 23, 42, 0.08)",
  fontSize: 12,
}

export function TrafficChart({ points }: { points: TrafficPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <AreaChart data={points} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="statsVisitors" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#16834a" stopOpacity={0.28} />
            <stop offset="100%" stopColor="#16834a" stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="statsSessions" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1f6fb2" stopOpacity={0.22} />
            <stop offset="100%" stopColor="#1f6fb2" stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="statsPageviews" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#b45309" stopOpacity={0.2} />
            <stop offset="100%" stopColor="#b45309" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid {...GRID_STYLE} vertical={false} />
        <XAxis dataKey="label" tick={AXIS_STYLE} tickLine={false} axisLine={false} minTickGap={16} />
        <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} allowDecimals={false} width={44} />
        <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={{ fontWeight: 600 }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Area
          type="monotone"
          dataKey="visitors"
          name="Visiteurs uniques"
          stroke="#16834a"
          strokeWidth={2}
          fill="url(#statsVisitors)"
        />
        <Area
          type="monotone"
          dataKey="sessions"
          name="Sessions"
          stroke="#1f6fb2"
          strokeWidth={2}
          fill="url(#statsSessions)"
        />
        <Area
          type="monotone"
          dataKey="pageviews"
          name="Pages vues"
          stroke="#b45309"
          strokeWidth={2}
          fill="url(#statsPageviews)"
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function NewReturningChart({ points }: { points: NewReturningPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={points} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid {...GRID_STYLE} vertical={false} />
        <XAxis dataKey="label" tick={AXIS_STYLE} tickLine={false} axisLine={false} minTickGap={20} />
        <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} allowDecimals={false} width={40} />
        <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={{ fontWeight: 600 }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="newVisitors" name="Nouveaux" stackId="a" fill="#16834a" radius={[3, 3, 0, 0]} />
        <Bar
          dataKey="returningVisitors"
          name="Récurrents"
          stackId="a"
          fill="#1f6fb2"
          radius={[3, 3, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function HourlyFrequencyChart({ data }: { data: FrequencyPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid {...GRID_STYLE} vertical={false} />
        <XAxis dataKey="hour" tick={AXIS_STYLE} tickLine={false} axisLine={false} interval={1} />
        <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} allowDecimals={false} width={36} />
        <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={(hour) => `${hour} h`} />
        <Bar dataKey="visitors" name="Visiteurs" fill="#16834a" radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function WeekdayChart({ data }: { data: WeekdayPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid {...GRID_STYLE} vertical={false} />
        <XAxis dataKey="label" tick={AXIS_STYLE} tickLine={false} axisLine={false} />
        <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} allowDecimals={false} width={36} />
        <Tooltip contentStyle={TOOLTIP_STYLE} />
        <Bar dataKey="visitors" name="Visiteurs" fill="#1f6fb2" radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function SourcePie({ data }: { data: SourcePoint[] }) {
  const nonEmpty = data.filter((entry) => entry.visitors > 0)
  return (
    <ResponsiveContainer width="100%" height={240}>
      <PieChart>
        <Pie
          data={nonEmpty}
          dataKey="visitors"
          nameKey="label"
          innerRadius={54}
          outerRadius={86}
          paddingAngle={2}
          stroke="#ffffff"
          strokeWidth={2}
        >
          {nonEmpty.map((entry, index) => (
            <Cell key={entry.source} fill={CHART_COLORS[index % CHART_COLORS.length]} />
          ))}
        </Pie>
        <Tooltip contentStyle={TOOLTIP_STYLE} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  )
}

export function BreakdownPie({ data }: { data: BreakdownRow[] }) {
  const nonEmpty = data.filter((entry) => entry.visitors > 0)
  return (
    <ResponsiveContainer width="100%" height={220}>
      <PieChart>
        <Pie
          data={nonEmpty}
          dataKey="visitors"
          nameKey="label"
          innerRadius={48}
          outerRadius={80}
          paddingAngle={2}
          stroke="#ffffff"
          strokeWidth={2}
        >
          {nonEmpty.map((entry, index) => (
            <Cell key={entry.key} fill={CHART_COLORS[index % CHART_COLORS.length]} />
          ))}
        </Pie>
        <Tooltip contentStyle={TOOLTIP_STYLE} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  )
}

export function SeoDailyChart({
  data,
}: {
  data: Array<{ date: string; clicks: number; impressions: number }>
}) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid {...GRID_STYLE} vertical={false} />
        <XAxis dataKey="date" tick={AXIS_STYLE} tickLine={false} axisLine={false} minTickGap={24} />
        <YAxis yAxisId="left" tick={AXIS_STYLE} tickLine={false} axisLine={false} width={44} />
        <YAxis
          yAxisId="right"
          orientation="right"
          tick={AXIS_STYLE}
          tickLine={false}
          axisLine={false}
          width={44}
        />
        <Tooltip contentStyle={TOOLTIP_STYLE} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Line
          yAxisId="left"
          type="monotone"
          dataKey="clicks"
          name="Clics"
          stroke="#16834a"
          strokeWidth={2}
          dot={false}
        />
        <Line
          yAxisId="right"
          type="monotone"
          dataKey="impressions"
          name="Impressions"
          stroke="#1f6fb2"
          strokeWidth={2}
          dot={false}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}
