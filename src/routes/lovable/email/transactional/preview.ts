import { createFileRoute } from "@tanstack/react-router";
import { createElement } from "react";
import { render } from "@react-email/render";

import { TEMPLATES } from "@/lib/email-templates/registry";

/** Template preview surface for Cloud → Emails. Gated by the email API key. */
export const Route = createFileRoute("/lovable/email/transactional/preview")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const apiKey = process.env["LOVABLE_API_KEY"];
        const auth = request.headers.get("authorization") ?? "";
        if (!apiKey || auth !== `Bearer ${apiKey}`) {
          return new Response("Not found", { status: 404 });
        }
        const name = new URL(request.url).searchParams.get("template") ?? "";
        const entry = TEMPLATES[name];
        if (!entry) return new Response("Unknown template", { status: 404 });
        const html = await render(createElement(entry.component, entry.previewData ?? {}));
        return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
      },
    },
  },
});
