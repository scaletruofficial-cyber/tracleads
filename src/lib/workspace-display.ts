/**
 * Pure display helpers for workspace data. Kept free of backend imports so the
 * role and trial wording can be tested and reused without loading a client.
 */

export type WorkspaceRole = "owner" | "manager" | "sales_agent" | "support_staff" | "viewer";

export type PlanInfo = {
  plan: string;
  trialEndsAt: string | null;
};

export const ROLE_LABELS: Record<WorkspaceRole, string> = {
  owner: "Business Owner/Admin",
  manager: "Manager",
  sales_agent: "Sales Agent",
  support_staff: "Support Staff",
  viewer: "Viewer",
};

const MS_PER_DAY = 86_400_000;

export function roleLabel(role: WorkspaceRole): string {
  return ROLE_LABELS[role] ?? ROLE_LABELS.viewer;
}

export function planLabel(workspace: PlanInfo, now: number = Date.now()): string {
  const plan = workspace.plan === "business" ? "Business" : workspace.plan;

  if (!workspace.trialEndsAt) {
    return `${plan} plan`;
  }

  const endsAt = new Date(workspace.trialEndsAt).getTime();
  if (Number.isNaN(endsAt)) {
    return `${plan} plan`;
  }

  const msLeft = endsAt - now;
  if (msLeft <= 0) {
    return `${plan} trial · ended`;
  }

  const daysLeft = Math.floor(msLeft / MS_PER_DAY);
  if (daysLeft >= 1) {
    return `${plan} trial · ${daysLeft} day${daysLeft === 1 ? "" : "s"} left`;
  }

  return `${plan} trial · ends today`;
}

export function getInitials(value: string): string {
  return (
    value
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "TW"
  );
}
