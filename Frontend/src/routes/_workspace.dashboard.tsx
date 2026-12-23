import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, Handshake, Trophy, UserPlus } from "lucide-react";

import { RecordLink } from "@/components/tasks/record-link";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ACTIVITY_ICONS, ACTIVITY_LABELS } from "@/lib/activities";
import { formatMoneyMap, type DashboardData } from "@/lib/dashboard";
import { DEAL_STAGE_LABELS } from "@/lib/deals";
import { timeAgo } from "@/lib/notifications";
import { formatDue, isOverdue, TASK_PRIORITY_LABELS } from "@/lib/tasks";
import { cn } from "@/lib/utils";

import { ErrorState } from "@/components/app/error-state";
import { MetricCard } from "@/components/app/metric-card";
import { PageHeader, SectionHeader } from "@/components/app/page-header";
import { PageContainer } from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/contexts/workspace";
import { api, errorMessage } from "@/lib/api";
import { LEAD_STATUS_INFO, LEAD_STATUSES } from "@/lib/leads";

export const Route = createFileRoute("/_workspace/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Tracleads" },
      {
        name: "description",
        content: "See new leads, open deals and tasks at a glance in your Tracleads workspace.",
      },
      { property: "og:title", content: "Dashboard — Tracleads" },
      {
        property: "og:description",
        content: "See what needs your attention today across leads, deals and tasks.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DashboardPage,
});

type Summary = {
  leads: { byStatus: Record<string, number>; newInRange: number };
};

function DashboardPage() {
  const { user, can, loading } = useWorkspace();
  const firstName = user.name.split(" ")[0];
  const showReports = can("reports.view");
  // Leads by status still comes from the reports endpoint (managers and admins only).
  const summary = useQuery({
    queryKey: ["reports-summary"],
    queryFn: () => api<Summary>("/reports/summary"),
    enabled: !loading && showReports,
  });
  const s = summary.data;

  // One call for the whole dashboard. Any section that fails comes back null and shows its own retry state.
  const tzOffset = -new Date().getTimezoneOffset();
  const dash = useQuery({
    queryKey: ["dashboard", tzOffset],
    queryFn: () => api<DashboardData>("/dashboard", { query: { tzOffset } }),
    enabled: !loading,
  });
  const d = dash.data;
  const k = d?.kpis;
  const v = (n: number | undefined) => (n === undefined ? "—" : String(n));
  const days = d?.period.days ?? 30;

  return (
    <PageContainer>
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description={
          d?.scope === "mine"
            ? "Your assigned leads, deals and tasks."
            : "Your workspace at a glance."
        }
        actions={
          can("leads.edit") ? (
            <Button asChild>
              <Link to="/leads">
                <UserPlus />
                Go to leads
              </Link>
            </Button>
          ) : null
        }
      />

      {dash.isError ? (
        <ErrorState
          title="We couldn't load your dashboard"
          description={errorMessage(dash.error)}
          onRetry={() => void dash.refetch()}
        />
      ) : (
        <>
          {d ? (
            <p className="-mt-3 text-xs text-muted-foreground">Updated {timeAgo(d.generatedAt)}</p>
          ) : null}

          {d && !k ? (
            <SectionError name="your key numbers" onRetry={() => void dash.refetch()} />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Open leads"
                value={v(k?.openLeads)}
                hint="New, contacted or qualified"
                icon={UserPlus}
              />
              <MetricCard
                label="Active deals"
                value={v(k?.activeDeals.count)}
                hint={k ? formatMoneyMap(k.activeDeals.value) : "—"}
                icon={Handshake}
              />
              <MetricCard
                label="Deals won"
                value={v(k?.dealsWon.count)}
                hint={k ? `${formatMoneyMap(k.dealsWon.value)} · last ${days} days` : "—"}
                icon={Trophy}
              />
              <MetricCard
                label="Tasks due today"
                value={v(k?.tasksDueToday)}
                hint={k ? `${k.tasksOverdue} overdue` : "—"}
                icon={CalendarClock}
              />
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-border bg-card p-5 shadow-soft">
              <SectionHeader title="Pipeline" description="Deals by stage." />
              {!d ? (
                <ListSkeleton />
              ) : !d.pipeline ? (
                <SectionError name="the pipeline" onRetry={() => void dash.refetch()} />
              ) : (
                <ul className="mt-4 space-y-3">
                  {(() => {
                    const max = Math.max(1, ...d.pipeline.map((p) => p.count));
                    return d.pipeline.map((p) => (
                      <li key={p.stage}>
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <Link
                            to="/deals"
                            className="text-foreground hover:text-primary-deep hover:underline"
                          >
                            {DEAL_STAGE_LABELS[p.stage]}
                          </Link>
                          <span className="text-muted-foreground">
                            {p.count} · {formatMoneyMap(p.value)}
                          </span>
                        </div>
                        <div
                          className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"
                          aria-hidden
                        >
                          <div
                            className={cn(
                              "h-full rounded-full",
                              p.stage === "lost"
                                ? "bg-destructive/60"
                                : p.stage === "won"
                                  ? "bg-success"
                                  : "bg-primary",
                            )}
                            style={{ width: `${(p.count / max) * 100}%` }}
                          />
                        </div>
                      </li>
                    ));
                  })()}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-border bg-card p-5 shadow-soft">
              <SectionHeader
                title="Tasks to focus on"
                description="Overdue first, then soonest due."
                actions={
                  <Button asChild variant="ghost" size="sm">
                    <Link to="/tasks">View all</Link>
                  </Button>
                }
              />
              {!d ? (
                <ListSkeleton />
              ) : !d.tasks ? (
                <SectionError name="tasks" onRetry={() => void dash.refetch()} />
              ) : d.tasks.length === 0 ? (
                <p className="mt-4 text-sm text-muted-foreground">
                  Nothing due. You're all caught up.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-border">
                  {d.tasks.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <Link
                          to="/tasks"
                          search={{ task: t.id }}
                          className="block truncate text-sm font-medium text-foreground hover:text-primary-deep hover:underline"
                        >
                          {t.title}
                        </Link>
                        <span
                          className={cn(
                            "text-xs",
                            isOverdue(t) ? "font-medium text-destructive" : "text-muted-foreground",
                          )}
                        >
                          {isOverdue(t) ? "Overdue · " : ""}
                          {formatDue(t)}
                        </span>
                      </div>
                      <Badge variant={t.priority === "high" ? "destructive" : "neutral"}>
                        {TASK_PRIORITY_LABELS[t.priority]}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="rounded-xl border border-border bg-card p-5 shadow-soft">
            <SectionHeader
              title="Recent activity"
              description={
                d?.scope === "mine"
                  ? "What you've logged recently."
                  : "Latest changes across your workspace."
              }
            />
            {!d ? (
              <ListSkeleton />
            ) : !d.activity ? (
              <SectionError name="recent activity" onRetry={() => void dash.refetch()} />
            ) : d.activity.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">
                No activity yet. Log a call or note on a lead, contact or deal.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-border">
                {d.activity.map((a) => {
                  const Icon = ACTIVITY_ICONS[a.type];
                  return (
                    <li key={a.id} className="flex items-start gap-3 py-2.5">
                      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-border text-primary">
                        <Icon className="size-3.5" strokeWidth={1.75} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-foreground">
                          {a.type === "system"
                            ? a.summary
                            : `${ACTIVITY_LABELS[a.type]}: ${a.summary}`}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          <time dateTime={a.occurredAt}>{timeAgo(a.occurredAt)}</time>
                        </p>
                      </div>
                      <RecordLink relation={a.relatedTo} />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {showReports ? (
            summary.isError ? (
              <SectionError name="leads by status" onRetry={() => void summary.refetch()} />
            ) : (
              <section className="rounded-xl border border-border bg-card p-5 shadow-soft">
                <SectionHeader
                  title="Leads by status"
                  description="Where your leads are right now."
                />
                <dl className="mt-4 grid gap-4 sm:grid-cols-5">
                  {LEAD_STATUSES.map((st) => (
                    <div key={st}>
                      <dt className="text-label text-muted-foreground">
                        {LEAD_STATUS_INFO[st].label}
                      </dt>
                      <dd className="mt-1 text-2xl font-semibold text-foreground">
                        {s ? (s.leads.byStatus[st] ?? 0) : "—"}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )
          ) : null}
        </>
      )}
    </PageContainer>
  );
}

function ListSkeleton() {
  return (
    <div className="mt-4 space-y-3">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-8 w-full rounded" />
      ))}
    </div>
  );
}

/** One widget failing must not blank the page: show a small retry state in its place. */
function SectionError({ name, onRetry }: { name: string; onRetry: () => void }) {
  return (
    <div className="mt-4 rounded-lg border border-border bg-muted/20 p-4 text-sm text-muted-foreground">
      We couldn't load {name}.{" "}
      <button type="button" onClick={onRetry} className="text-primary-deep underline">
        Try again
      </button>
    </div>
  );
}
