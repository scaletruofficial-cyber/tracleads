import type { ComponentType } from "react";

import { template as workspaceInvitation } from "./workspace-invitation";

export interface TemplateEntry {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  component: ComponentType<any>;
  subject: string;
  displayName?: string;
  previewData?: Record<string, unknown>;
  to?: string;
}

export const TEMPLATES = {
  "workspace-invitation": workspaceInvitation,
} satisfies Record<string, TemplateEntry>;
