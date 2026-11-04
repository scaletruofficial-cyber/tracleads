import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, Handshake, Trophy, UserPlus } from "lucide-react";

import { ErrorState } from "@/components/app/error-state";
import { MetricCard } from "@/components/app/metric-card";
import { PageHeader, SectionHeader } from "@/components/app/page-header";
import { PageContainer } from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/contexts/workspace";
import { api, errorMessage } from "@/lib/api";
import { formatMoney, LEAD_STATUS_INFO, LEAD_STATUSES } from "@/lib/leads";

export const Route = createFileRoute("/_workspace/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Tracleads" },
      { name: "description", content: "See new leads, open deals and tasks at a glance in your Tracleads workspace." },
      { property: "og:title", content: "Dashboard — Tracleads" },
      { property: "og:description", content: "See what needs your attention today across leads, deals and tasks." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DashboardPage,
});

type Summary = {
  leads: { byStatus: Record<string, number>; newInRange: number };
  deals: { openPipelineValue: number; won: { count: number; value: number } };
  tasks: { open: number; overdue: number; completedInRange: number };
};

function DashboardPage() {
  const { user, can, loading } = useWorkspace();
  const firstName = user.name.split(" ")[0];
  const showReports = can("reports.view");
  const summary = useQuery({
    queryKey: ["reports-summary"],
    queryFn: () => api<Summary>("/reports/summary"),
    enabled: !loading && showReports,
  });
  const s = summary.data;
  const v = (n: number | undefined, f: (n: number) => string = String) => (n === undefined ? "—" : f(n));

  return (
    <PageContainer>
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description={showReports ? "Your workspace over the last 30 days." : "Jump back into your work."}
        actions={can("leads.edit") ? <Button asChild><Link to="/leads"><UserPlus />Go to leads</Link></Button> : null}
      />

      {showReports ? (
        summary.isError ? (
          <ErrorState title="We couldn't load your numbers" description={errorMessage(summary.error)} onRetry={() => void summary.refetch()} />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard label="New leads" value={v(s?.leads.newInRange)} hint="Last 30 days" icon={UserPlus} />
              <MetricCard label="Open pipeline" value={v(s?.deals.openPipelineValue, (n) => formatMoney(n))} hint="Value of open deals" icon={Handshake} />
              <MetricCard label="Deals won" value={v(s?.deals.won.count)} hint={s ? formatMoney(s.deals.won.value) : "—"} icon={Trophy} />
              <MetricCard label="Open tasks" value={v(s?.tasks.open)} hint={s ? `${s.tasks.overdue} overdue` : "—"} icon={CalendarClock} />
            </div>
            <section className="rounded-xl border border-border bg-card p-5 shadow-soft">
              <SectionHeader title="Leads by status" description="Where your leads are right now." />
              <dl className="mt-4 grid gap-4 sm:grid-cols-5">
                {LEAD_STATUSES.map((st) => (
                  <div key={st}>
                    <dt className="text-label text-muted-foreground">{LEAD_STATUS_INFO[st].label}</dt>
                    <dd className="mt-1 text-2xl font-semibold text-foreground">{s ? (s.leads.byStatus[st] ?? 0) : "—"}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </>
        )
      ) : (
        <section className="rounded-xl border border-border bg-card p-5 shadow-soft">
          <SectionHeader title="Your leads" description="Open the leads list to see what's assigned to you." />
          <Button asChild variant="secondary" className="mt-4"><Link to="/leads" search={{ assignee: "me" }}>View my leads</Link></Button>
        </section>
      )}
    </PageContainer>
  );
}
