import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";

import { TokenPageShell, tokenHead } from "@/components/app/token-page";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth";
import { api, errorMessage } from "@/lib/api";

export const Route = createFileRoute("/verify-email")({
  validateSearch: z.object({ token: z.string().optional().catch(undefined) }),
  head: () => tokenHead("Verify your email", "Confirm the email address on your Tracleads account."),
  component: VerifyEmailPage,
});

function VerifyEmailPage() {
  const { token } = Route.useSearch();
  const { refresh } = useAuth();
  const [state, setState] = useState<"working" | "done" | "error">(token ? "working" : "error");
  const [message, setMessage] = useState(token ? "" : "This verification link isn't valid.");
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    api("/auth/verify-email", { method: "POST", body: { token }, auth: false })
      .then(() => {
        setState("done");
        void refresh();
      })
      .catch((e) => {
        setState("error");
        setMessage(errorMessage(e));
      });
  }, [token, refresh]);

  return (
    <TokenPageShell
      title={state === "done" ? "Email verified" : state === "working" ? "Verifying…" : "We couldn't verify your email"}
      {...(state === "done" ? { description: "Thanks — your email address is confirmed." } : message ? { description: message } : {})}
    >
      {state !== "working" ? (
        <Button asChild className="w-full"><Link to="/dashboard">Continue to Tracleads</Link></Button>
      ) : null}
    </TokenPageShell>
  );
}
