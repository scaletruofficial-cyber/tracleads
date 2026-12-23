import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { Wordmark } from "@/components/site/wordmark";

/** Simple centered shell for the emailed-link pages (reset, verify, accept invite). */
export function TokenPageShell({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-sm">
        <Link to="/" className="mb-8 inline-flex w-fit">
          <Wordmark />
        </Link>
        <h1 className="text-page-title text-foreground">{title}</h1>
        {description ? <p className="mt-2 text-body text-muted-foreground">{description}</p> : null}
        <div className="mt-8">{children}</div>
      </div>
    </main>
  );
}

export function tokenHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} — Tracleads` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} — Tracleads` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  };
}
