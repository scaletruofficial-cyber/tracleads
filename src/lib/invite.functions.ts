import { createServerFn } from "@tanstack/react-start";
import { getRequest, getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ASSIGNABLE_ROLES } from "@/lib/team";

const ROLE_VALUES = ASSIGNABLE_ROLES.map((r) => r.value) as [string, ...string[]];

const inviteInput = z.object({
  workspaceId: z.string().uuid(),
  email: z.string().email().max(255),
  fullName: z.string().trim().min(2).max(120),
  role: z.enum(ROLE_VALUES),
  message: z.string().trim().max(500).optional(),
});

/** Origin of the incoming request, so invite links work on preview, published and custom domains. */
function requestOrigin(): string {
  const url = new URL(getRequest().url);
  const host = getRequestHeader("x-forwarded-host") ?? url.host;
  const proto = getRequestHeader("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${proto}://${host}`;
}

async function inviterName(
  supabase: {
    from: (t: string) => unknown;
  },
  workspaceId: string,
  userId: string,
): Promise<string | undefined> {
  const { data } = await (supabase.from("workspace_members") as any)
    .select("full_name, email")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  return (data?.full_name as string) || (data?.email as string) || undefined;
}

export const inviteMemberWithEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => inviteInput.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: token, error } = await supabase.rpc("invite_member", {
      _workspace_id: data.workspaceId,
      _email: data.email,
      _full_name: data.fullName,
      _role: data.role,
      _message: data.message ?? "",
    });
    if (error) throw new Error(error.message);

    const inviteUrl = `${requestOrigin()}/invite/${token}`;

    const [{ data: workspace }, inviter] = await Promise.all([
      supabase.from("workspaces").select("name").eq("id", data.workspaceId).maybeSingle(),
      inviterName(supabase, data.workspaceId, userId),
    ]);

    const { sendInvitationEmail } = await import("@/lib/invite-email.server");
    const emailSent = await sendInvitationEmail({
      email: data.email,
      inviteeName: data.fullName,
      workspaceName: workspace?.name,
      inviterName: inviter,
      role: data.role,
      message: data.message,
      inviteUrl,
      idempotencyKey: `workspace-invitation-${token}`,
    });

    return { token: token as string, emailSent };
  });

export const resendInvitationWithEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ invitationId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: token, error } = await supabase.rpc("resend_invitation", {
      _invitation_id: data.invitationId,
    });
    if (error) throw new Error(error.message);

    const { data: invite } = await supabase
      .from("workspace_invitations")
      .select("email, full_name, role, workspace_id")
      .eq("id", data.invitationId)
      .maybeSingle();
    if (!invite) return { emailSent: false };

    const inviteUrl = `${requestOrigin()}/invite/${token}`;

    const [{ data: workspace }, inviter] = await Promise.all([
      supabase.from("workspaces").select("name").eq("id", invite.workspace_id).maybeSingle(),
      inviterName(supabase, invite.workspace_id, userId),
    ]);

    const { sendInvitationEmail } = await import("@/lib/invite-email.server");
    const emailSent = await sendInvitationEmail({
      email: invite.email,
      inviteeName: invite.full_name,
      workspaceName: workspace?.name,
      inviterName: inviter,
      role: invite.role,
      inviteUrl,
      idempotencyKey: `workspace-invitation-resend-${data.invitationId}-${token}`,
    });

    return { emailSent };
  });
