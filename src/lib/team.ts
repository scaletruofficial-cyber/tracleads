/**
 * Pure team helpers. Permissions themselves live in the database
 * (role_permissions + has_permission); this file only holds wording.
 */
import { ROLE_LABELS, type WorkspaceRole } from "@/lib/workspace-display";

export type AssignableRole = {
  value: WorkspaceRole;
  label: string;
  description: string;
  summary: string;
};

/** Business-team roles. Super Admin is platform-only and intentionally absent. */
export const ASSIGNABLE_ROLES: AssignableRole[] = [
  {
    value: "owner",
    label: ROLE_LABELS.owner,
    description: "Full control of the business workspace.",
    summary: "Can see and change everything, including the team and workspace settings.",
  },
  {
    value: "manager",
    label: ROLE_LABELS.manager,
    description: "Manage team operations and business workflows.",
    summary: "Works with all sales and customer records, sees reports and the team list.",
  },
  {
    value: "sales_agent",
    label: ROLE_LABELS.sales_agent,
    description: "Work with assigned sales and customer records.",
    summary: "Works with leads, contacts, companies, deals and tasks. No reports or team access.",
  },
  {
    value: "support_staff",
    label: ROLE_LABELS.support_staff,
    description: "Handle customer information and support work.",
    summary: "Works with contacts and tasks, can view companies. No sales pipeline access.",
  },
  {
    value: "viewer",
    label: ROLE_LABELS.viewer,
    description: "Read-only access.",
    summary: "Can look at records and reports but can't create, edit or invite anyone.",
  },
];

export function roleInfo(role: WorkspaceRole): AssignableRole {
  return ASSIGNABLE_ROLES.find((r) => r.value === role) ?? ASSIGNABLE_ROLES[4]!;
}

export const INVITE_LIFETIME_DAYS = 7;

export type InvitationDisplayStatus = "pending" | "accepted" | "cancelled" | "expired";

export function invitationStatus(
  status: string,
  expiresAt: string,
  now: number = Date.now(),
): InvitationDisplayStatus {
  if (status === "accepted" || status === "cancelled") return status;
  return new Date(expiresAt).getTime() < now ? "expired" : "pending";
}

const ERROR_MESSAGES: Record<string, string> = {
  permission_denied: "Your current role doesn't have permission to perform this action.",
  already_member: "This person is already a member of the workspace.",
  invalid_input: "Check the name and email and try again.",
  invalid_role: "Choose one of the listed roles.",
  cannot_change_self: "You can't change your own role or access.",
  cannot_change_creator: "The person who created this workspace always keeps full access.",
  invitation_unavailable: "This invitation has already been used or was cancelled.",
  invitation_expired: "This invitation has expired. Ask the workspace owner to send a new one.",
  email_mismatch: "This invitation was sent to a different email address.",
  not_signed_in: "Please sign in to accept this invitation.",
};

/** Turns a backend error into friendly wording; never shows raw errors. */
export function friendlyTeamError(error: { message?: string } | null | undefined): string {
  const msg = error?.message ?? "";
  const key = Object.keys(ERROR_MESSAGES).find((k) => msg.includes(k));
  return key ? ERROR_MESSAGES[key]! : "Something went wrong. Please try again.";
}

const PENDING_INVITE_KEY = "tracleads.pendingInvite";

export function setPendingInvite(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem(PENDING_INVITE_KEY, token);
  else window.localStorage.removeItem(PENDING_INVITE_KEY);
}

export function getPendingInvite(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(PENDING_INVITE_KEY);
}
