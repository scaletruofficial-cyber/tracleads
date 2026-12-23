import type { Activity } from "@/lib/activities";
import type { DealStage } from "@/lib/deals";
import { formatDealValue } from "@/lib/deals";
import type { Task } from "@/lib/tasks";

/** Response of GET /dashboard. Each section is null when it failed to load (named in meta.errors). */
export type MoneyByCurrency = Record<string, number>;

export type DashboardData = {
  scope: "workspace" | "mine";
  generatedAt: string;
  period: { from: string; to: string; days: number };
  kpis: {
    openLeads: number;
    activeDeals: { count: number; value: MoneyByCurrency };
    tasksDueToday: number;
    tasksOverdue: number;
    dealsWon: { count: number; value: MoneyByCurrency; from: string; to: string; days: number };
  } | null;
  pipeline: { stage: DealStage; count: number; value: MoneyByCurrency }[] | null;
  tasks: Task[] | null;
  activity: Activity[] | null;
};

/** One line per currency; amounts in different currencies are never added together. */
export function formatMoneyMap(value: MoneyByCurrency | undefined): string {
  const entries = Object.entries(value ?? {}).filter(([, amount]) => amount > 0);
  if (!entries.length) return "—";
  return entries.map(([currency, amount]) => formatDealValue(amount, currency)).join(" · ");
}
