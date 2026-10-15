/**
 * Server-only helper: sends the workspace-invitation email.
 * Never blocks the invite flow — any send failure returns false so the
 * caller can fall back to the copyable invite link.
 */
import { sendTemplateEmail } from "@/lib/email-templates/send-email";
import { roleInfo } from "@/lib/team";
import type { WorkspaceRole } from "@/lib/workspace-display";

export async function sendInvitationEmail(params: {
  email: string;
  inviteeName: string;
  workspaceName?: string | undefined;
  inviterName?: string | undefined;
  role: WorkspaceRole;
  message?: string | undefined;
  inviteUrl: string;
  idempotencyKey: string;
}): Promise<boolean> {
  try {
    const result = await sendTemplateEmail("workspace-invitation", params.email, {
      templateData: {
        inviteeName: params.inviteeName,
        workspaceName: params.workspaceName,
        inviterName: params.inviterName,
        roleLabel: roleInfo(params.role).label,
        message: params.message || undefined,
        inviteUrl: params.inviteUrl,
        expiresDays: 7,
      },
      idempotencyKey: params.idempotencyKey,
    });
    return result.sent;
  } catch (error) {
    // Domain still verifying, rate limits, provider errors — the invite link
    // remains the fallback, so log and report "not sent" instead of throwing.
    console.error("Invitation email failed:", error);
    return false;
  }
}
