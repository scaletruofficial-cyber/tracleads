import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * The workspace dashboard is the entry point for Tracleads.
 * A later sprint will redirect unauthenticated visitors to /auth/login instead.
 */
export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
});
