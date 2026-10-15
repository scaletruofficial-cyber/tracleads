/**
 * Server-only send helper for app emails. Renders a registered template and
 * sends it through Lovable's managed email API. Never import this from
 * client code.
 */
import { createElement } from "react";
import { render } from "@react-email/render";
import { EmailAPIError, sendLovableEmail } from "@lovable.dev/email-js";

import { TEMPLATES } from "./registry";

export const SITE_NAME = "Tracleads";
// Filled in once the sender domain is configured (Cloud → Emails). Until
// then sends fail fast and callers fall back to the copyable invite link.
export const SENDER_DOMAIN = "";
export const FROM_DOMAIN = "";

export type SendTemplateResult = { sent: true } | { sent: false; reason: "recipient_suppressed" };

export async function sendTemplateEmail(
  templateName: string,
  to: string,
  options: { templateData?: Record<string, unknown>; idempotencyKey?: string } = {},
): Promise<SendTemplateResult> {
  const entry = TEMPLATES[templateName];
  if (!entry) throw new Error(`Unknown email template: ${templateName}`);
  if (!SENDER_DOMAIN || !FROM_DOMAIN) {
    throw new EmailAPIError(0, "Sender domain is not configured yet.", null, "domain_not_configured");
  }
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new EmailAPIError(0, "Email API key is missing.", null, "missing_api_key");

  const element = createElement(entry.component, options.templateData ?? {});
  const html = await render(element);
  const text = await render(element, { plainText: true });

  try {
    await sendLovableEmail(
      {
        to,
        from: { name: SITE_NAME, address: `noreply@${FROM_DOMAIN}` },
        sender_domain: SENDER_DOMAIN,
        subject: entry.subject,
        html,
        text,
        purpose: "transactional",
        ...(options.idempotencyKey ? { idempotency_key: options.idempotencyKey } : {}),
      },
      { apiKey, ...(options.idempotencyKey ? { idempotencyKey: options.idempotencyKey } : {}) },
    );
    return { sent: true };
  } catch (error) {
    if (error instanceof EmailAPIError && error.code === "recipient_suppressed") {
      return { sent: false, reason: "recipient_suppressed" };
    }
    throw error;
  }
}
