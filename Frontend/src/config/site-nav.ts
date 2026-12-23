/** Public website navigation — single source of truth for header and footer. */
export type SiteNavItem = { label: string; path: string };

export const siteNav: SiteNavItem[] = [
  { label: "Features", path: "/features" },
  { label: "Solutions", path: "/solutions" },
  { label: "Integrations", path: "/integrations" },
  { label: "Pricing", path: "/pricing" },
  { label: "Resources", path: "/resources" },
];

export const footerNav: { title: string; items: SiteNavItem[] }[] = [
  {
    title: "Product",
    items: [
      { label: "Features", path: "/features" },
      { label: "Solutions", path: "/solutions" },
      { label: "Integrations", path: "/integrations" },
      { label: "Pricing", path: "/pricing" },
    ],
  },
  {
    title: "Company",
    items: [
      { label: "About", path: "/about" },
      { label: "Resources", path: "/resources" },
      { label: "Contact", path: "/contact" },
    ],
  },
  {
    title: "Get started",
    items: [
      { label: "Start free trial", path: "/auth/signup" },
      { label: "Login", path: "/auth/login" },
      { label: "Book a demo", path: "/contact" },
    ],
  },
];
