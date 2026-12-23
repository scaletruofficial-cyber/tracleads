import {
  Building2,
  CalendarDays,
  Contact,
  Handshake,
  LayoutDashboard,
  ListChecks,
  PieChart,
  Settings,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";

/**
 * Single source of truth for business workspace navigation.
 *
 * `permission` is declared now so a later sprint can filter items by RBAC
 * without touching the sidebar component itself.
 */
export type NavGroupId = "main" | "work" | "insights" | "manage";

export type NavItem = {
  label: string;
  path: string;
  icon: LucideIcon;
  permission: string;
};

export type NavGroup = {
  id: NavGroupId;
  label: string;
  items: NavItem[];
};

export const navigation: NavGroup[] = [
  {
    id: "main",
    label: "Main",
    items: [
      { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard, permission: "dashboard.view" },
      { label: "Leads", path: "/leads", icon: UserPlus, permission: "leads.view" },
      { label: "Contacts", path: "/contacts", icon: Contact, permission: "contacts.view" },
      { label: "Companies", path: "/companies", icon: Building2, permission: "companies.view" },
      { label: "Deals", path: "/deals", icon: Handshake, permission: "deals.view" },
    ],
  },
  {
    id: "work",
    label: "Work",
    items: [
      { label: "Tasks", path: "/tasks", icon: ListChecks, permission: "tasks.view" },
      { label: "Calendar", path: "/calendar", icon: CalendarDays, permission: "calendar.view" },
    ],
  },
  {
    id: "insights",
    label: "Insights",
    items: [{ label: "Reports", path: "/reports", icon: PieChart, permission: "reports.view" }],
  },
  {
    id: "manage",
    label: "Manage",
    items: [
      { label: "Team", path: "/team", icon: Users, permission: "team.view" },
      { label: "Settings", path: "/settings", icon: Settings, permission: "settings.view" },
    ],
  },
];
