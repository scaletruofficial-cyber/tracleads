import { createFileRoute } from "@tanstack/react-router";
import { CalendarClock, Handshake, ListChecks, UserPlus, Users } from "lucide-react";

import { EmptyState } from "@/components/app/empty-state";
import { MetricCard } from "@/components/app/metric-card";
import { PageHeader, SectionHeader } from "@/components/app/page-header";
import { PageContainer } from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/contexts/workspace";

export const Route = createFileRoute("/_workspace/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Tracleads" },
      {
        name: "description",
        content:
          "See new leads, active deals, follow-ups and customers at a glance in your Tracleads workspace.",
      },
      { property: "og:title", content: "Dashboard — Tracleads" },
      {
        property: "og:description",
        content: "See what needs your attention today across leads, deals and follow-ups.",
      },
    ],
  }),
  component: DashboardPage,
});

function DashboardPage() {
  const { user } = useWorkspace();
  const firstName = user.name.split(" ")[0];

  return (
    <PageContainer>
      <PageHeader
        title={`Good morning, ${firstName}`}
        description="Here's what needs your attention today."
        actions={
          <Button>
            <UserPlus />
            Add lead
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="New leads" value="—" hint="No data yet" icon={UserPlus} />
        <MetricCard label="Active deals" value="—" hint="No data yet" icon={Handshake} />
        <MetricCard label="Follow-ups" value="—" hint="No data yet" icon={CalendarClock} />
        <MetricCard label="Customers" value="—" hint="No data yet" icon={Users} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="rounded-xl border border-border bg-card p-5 shadow-soft">
          <SectionHeader
            title="Recent leads"
            description="The newest people who reached out to your business."
          />
          <EmptyState
            variant="bare"
            icon={UserPlus}
            title="No leads yet"
            description="Connect your website or add your first lead to start tracking your pipeline."
            action={<Button size="sm">Add lead</Button>}
          />
        </section>

        <section className="rounded-xl border border-border bg-card p-5 shadow-soft">
          <SectionHeader title="Upcoming tasks" description="Follow-ups due soon." />
          <EmptyState
            variant="bare"
            icon={ListChecks}
            title="Nothing scheduled"
            description="Tasks and follow-ups you create will show up here."
          />
        </section>
      </div>
    </PageContainer>
  );
}
