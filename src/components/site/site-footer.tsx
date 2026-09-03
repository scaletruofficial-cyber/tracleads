import { Link } from "@tanstack/react-router";

import { footerNav } from "@/config/site-nav";
import { Wordmark } from "@/components/site/wordmark";

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto grid w-full max-w-[1200px] gap-10 px-4 py-14 md:grid-cols-[1.4fr_repeat(3,1fr)] lg:px-8">
        <div className="space-y-3">
          <Wordmark />
          <p className="max-w-xs text-sm text-muted-foreground">
            Track leads. Automate sales. Manage customers — in one calm workspace.
          </p>
          <p className="text-sm text-muted-foreground">Built by Scaletru.</p>
        </div>

        {footerNav.map((group) => (
          <nav key={group.title} aria-label={group.title} className="space-y-3">
            <p className="text-eyebrow text-muted-foreground">{group.title}</p>
            <ul className="space-y-2">
              {group.items.map((item) => (
                <li key={`${group.title}-${item.path}`}>
                  <Link
                    to={item.path}
                    className="text-sm text-foreground transition-colors hover:text-primary-deep"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t border-border">
        <div className="mx-auto w-full max-w-[1200px] px-4 py-5 lg:px-8">
          <p className="text-sm text-muted-foreground">
            © {new Date().getFullYear()} Tracleads. A Scaletru product.
          </p>
        </div>
      </div>
    </footer>
  );
}
