import { Link } from "@tanstack/react-router";
import { Menu } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { siteNav } from "@/config/site-nav";
import { Wordmark } from "@/components/site/wordmark";

export function SiteHeader() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card/90 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center gap-6 px-4 lg:px-8">
        <Link to="/" className="shrink-0" aria-label="Tracleads home">
          <Wordmark />
        </Link>

        <nav aria-label="Main" className="hidden flex-1 items-center gap-1 lg:flex">
          {siteNav.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className="rounded-lg px-3 py-2 text-label text-muted-foreground transition-colors hover:bg-primary-soft hover:text-primary-deep"
              activeProps={{ className: "bg-primary-soft text-primary-deep" }}
              activeOptions={{ exact: item.path === "/" }}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Button asChild variant="tertiary" size="sm" className="hidden sm:inline-flex">
            <Link to="/auth/login">Login</Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/auth/signup">Start Free Trial</Link>
          </Button>

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="tertiary" size="icon-sm" className="lg:hidden" aria-label="Open menu">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetTitle className="text-section-title">Menu</SheetTitle>
              <nav aria-label="Mobile" className="mt-6 flex flex-col gap-1">
                {siteNav.map((item) => (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => setOpen(false)}
                    className="rounded-lg px-3 py-2.5 text-body text-foreground transition-colors hover:bg-primary-soft hover:text-primary-deep"
                  >
                    {item.label}
                  </Link>
                ))}
                <Link
                  to="/auth/login"
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-body text-foreground transition-colors hover:bg-primary-soft hover:text-primary-deep"
                >
                  Login
                </Link>
              </nav>
              <Button asChild className="mt-6 w-full">
                <Link to="/auth/signup" onClick={() => setOpen(false)}>
                  Start Free Trial
                </Link>
              </Button>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
