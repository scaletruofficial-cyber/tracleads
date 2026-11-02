/**
 * Role rules from the backend guide. Used only to hide controls in advance;
 * the API remains the authority and answers 403 otherwise.
 */
export const ROLES = ["admin", "manager", "sales_agent", "support_staff", "viewer", "super_admin"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Business Owner/Admin",
  manager: "Manager",
  sales_agent: "Sales Agent",
  support_staff: "Support Staff",
  viewer: "Viewer",
  super_admin: "Platform Admin",
};

const CRM = ["leads", "contacts", "companies", "deals", "tasks"] as const;
const VIEW = ["dashboard.view", "calendar.view", ...CRM.map((r) => `${r}.view`)];

export function permissionsFor(role: Role | null | undefined): Set<string> {
  const p = new Set<string>();
  if (!role || role === "super_admin") {
    if (role === "super_admin") p.add("admin.view");
    return p;
  }
  VIEW.forEach((v) => p.add(v));
  const edit = (r: string) => p.add(`${r}.edit`);
  const del = (r: string) => p.add(`${r}.delete`);

  if (role === "admin" || role === "manager") {
    CRM.forEach((r) => (edit(r), del(r)));
    p.add("leads.assign");
    p.add("reports.view");
    p.add("team.view");
  }
  if (role === "admin") {
    p.add("team.manage");
    p.add("settings.view");
    p.add("integrations.view");
    p.add("audit.view");
  }
  if (role === "sales_agent") CRM.forEach(edit);
  if (role === "support_staff") (edit("tasks"), del("tasks"));
  return p;
}

export function roleLabel(role: string | null | undefined): string {
  return ROLE_LABELS[role as Role] ?? "Member";
}

export const INVITABLE_ROLES: { value: Exclude<Role, "super_admin">; label: string; summary: string }[] = [
  { value: "admin", label: ROLE_LABELS.admin, summary: "Can see and change everything in the workspace." },
  { value: "manager", label: ROLE_LABELS.manager, summary: "Works with all records, sees reports and the team list." },
  { value: "sales_agent", label: ROLE_LABELS.sales_agent, summary: "Creates and edits leads, contacts, companies, deals and tasks." },
  { value: "support_staff", label: ROLE_LABELS.support_staff, summary: "Reads everything; manages tasks only." },
  { value: "viewer", label: ROLE_LABELS.viewer, summary: "Read-only access." },
];
