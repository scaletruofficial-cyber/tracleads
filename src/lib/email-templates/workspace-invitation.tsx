import React from "react";
import { Body, Button, Container, Head, Heading, Hr, Html, Preview, Section, Text } from "@react-email/components";

import type { TemplateEntry } from "./registry";

interface Props {
  inviteeName?: string;
  workspaceName?: string;
  inviterName?: string;
  roleLabel?: string;
  message?: string;
  inviteUrl?: string;
  expiresDays?: number;
}

const Email = ({ inviteeName, workspaceName, inviterName, roleLabel, message, inviteUrl, expiresDays }: Props) => {
  const workspace = workspaceName || "a Tracleads workspace";
  const inviter = inviterName || "A teammate";
  const url = inviteUrl || "https://example.com/invite/token";
  const days = expiresDays ?? 7;
  return (
    <Html lang="en" dir="ltr">
      <Head />
      <Preview>
        {inviter} invited you to join {workspace} on Tracleads
      </Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={brand}>
            <Text style={wordmark}>Tracleads</Text>
          </Section>
          <Heading style={heading}>You're invited to join {workspace}</Heading>
          <Text style={text}>
            {inviteeName ? `Hi ${inviteeName}, ` : "Hi, "}
            {inviter} has invited you to join <strong>{workspace}</strong> on Tracleads
            {roleLabel ? (
              <>
                {" "}
                as <strong>{roleLabel}</strong>
              </>
            ) : null}
            .
          </Text>
          {message ? (
            <Section style={messageBox}>
              <Text style={messageText}>&ldquo;{message}&rdquo;</Text>
            </Section>
          ) : null}
          <Section style={ctaSection}>
            <Button style={button} href={url}>
              Accept invitation
            </Button>
          </Section>
          <Text style={small}>
            This invitation works only for this email address and expires in {days} days. If the button doesn't
            work, copy and paste this link into your browser:
          </Text>
          <Text style={linkText}>{url}</Text>
          <Hr style={hr} />
          <Text style={footer}>
            Tracleads — the calm workspace for growing businesses. If you weren't expecting this invitation, you
            can ignore this email.
          </Text>
        </Container>
      </Body>
    </Html>
  );
};

export const template = {
  component: Email,
  subject: "You've been invited to join a workspace on Tracleads",
  displayName: "Workspace invitation",
  previewData: {
    inviteeName: "Tunde",
    workspaceName: "Blue Harbour Realty",
    inviterName: "Ada",
    roleLabel: "Sales Agent",
    message: "Looking forward to working with you!",
    inviteUrl: "https://example.com/invite/example-token",
    expiresDays: 7,
  },
} satisfies TemplateEntry;

const main = {
  backgroundColor: "#ffffff",
  fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
};

const container = {
  margin: "0 auto",
  padding: "32px 24px",
  maxWidth: "560px",
};

const brand = {
  marginBottom: "24px",
};

const wordmark = {
  color: "#3159D8",
  fontSize: "18px",
  fontWeight: 700 as const,
  letterSpacing: "-0.02em",
  margin: "0",
};

const heading = {
  color: "#172033",
  fontSize: "22px",
  fontWeight: 600 as const,
  letterSpacing: "-0.02em",
  lineHeight: "1.3",
  margin: "0 0 12px",
};

const text = {
  color: "#172033",
  fontSize: "15px",
  lineHeight: "1.6",
  margin: "0 0 16px",
};

const messageBox = {
  backgroundColor: "#EEF3FF",
  borderRadius: "12px",
  padding: "12px 16px",
  margin: "0 0 16px",
};

const messageText = {
  color: "#3159D8",
  fontSize: "14px",
  lineHeight: "1.6",
  margin: "0",
};

const ctaSection = {
  margin: "24px 0",
};

const button = {
  backgroundColor: "#4F7CFF",
  borderRadius: "12px",
  color: "#ffffff",
  display: "inline-block",
  fontSize: "15px",
  fontWeight: 600 as const,
  padding: "12px 28px",
  textDecoration: "none",
};

const small = {
  color: "#667085",
  fontSize: "13px",
  lineHeight: "1.6",
  margin: "0 0 8px",
};

const linkText = {
  color: "#3159D8",
  fontSize: "13px",
  lineHeight: "1.6",
  margin: "0 0 24px",
  wordBreak: "break-all" as const,
};

const hr = {
  borderColor: "#E6EAF0",
  margin: "24px 0",
};

const footer = {
  color: "#667085",
  fontSize: "12px",
  lineHeight: "1.6",
  margin: "0",
};
