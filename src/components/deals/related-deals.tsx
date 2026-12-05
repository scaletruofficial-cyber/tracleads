import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useWorkspace } from "@/contexts/workspace";
import { apiList, errorMessage } from "@/lib/api";
import { DEAL_STAGE_LABELS, formatDealValue, type Deal } from "@/lib/deals";

type RelatedDealsProps = { contactId?: string; companyId?: string };

export function RelatedDeals({ contactId, companyId }: RelatedDealsProps) {
  const { can, loading } = useWorkspace();
  const filter = contactId ? { contactId } : companyId ? { companyId } : {};
  const queryKey = contactId ? ["contact-deals", contactId] : ["company-deals", companyId];
  const deals = useQuery({
    queryKey,
    queryFn: () => apiList<Deal>("/deals", { ...filter, limit: 10 }),
    enabled: !loading && can("deals.view") && Boolean(contactId || companyId),
  });

  if (loading || !can("deals.view")) return null;

  return (
    <section className="space-y-3 border-t border-border pt-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-section-title text-foreground">Related deals{deals.data ? ` (${deals.data.meta.total})` : ""}</h2>
      </div>
      {deals.isError ? (
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span>{errorMessage(deals.error)}</span>
          <Button size="sm" variant="secondary" onClick={() => void deals.refetch()}>Try again</Button>
        </div>
      ) : deals.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading related deals…</p>
      ) : deals.data?.data.length ? (
        <ul className="divide-y divide-border">
          {deals.data.data.map((deal) => (
            <li key={deal.id}>
              <Link to="/deals/$dealId" params={{ dealId: deal.id }} className="flex flex-wrap items-center justify-between gap-3 py-3 hover:bg-muted/20">
                <span className="min-w-0 flex-1 truncate font-medium text-foreground">{deal.title}</span>
                <span className="text-sm font-medium text-foreground">{formatDealValue(deal.value, deal.currency)}</span>
                <Badge variant={deal.stage === "won" ? "success" : deal.stage === "lost" ? "destructive" : "default"}>{DEAL_STAGE_LABELS[deal.stage]}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No deals are linked to this record yet.</p>
      )}
    </section>
  );
}