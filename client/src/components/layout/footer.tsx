import Link from "next/link";
import { siteConfig } from "@/config/site";

export interface FooterCategoryLink {
  id: string;
  name: string;
  href: string;
}

export interface PublicFooterProps {
  categories?: readonly FooterCategoryLink[];
}

const quickLinks = [
  { label: "Home", href: "/" },
  { label: "About Us", href: "/about" },
  { label: "Services", href: "/services" },
  { label: "Categories", href: "/waste-categories" },
] as const;

export function PublicFooter({ categories = [] }: PublicFooterProps) {
  return (
    <footer className="border-t border-border bg-card text-card-foreground">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr] lg:px-8">
        <section aria-labelledby="footer-brand">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              aria-hidden="true"
              className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-primary to-accent text-lg font-bold text-primary-foreground shadow-sm"
            >
              N
            </span>
            <span
              id="footer-brand"
              className="text-lg font-semibold tracking-tight"
            >
              NUVYRA
            </span>
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-6 text-muted-foreground">
            A smarter way to request waste collection, track pickups, and
            support recycling in your community.
          </p>
        </section>

        <nav aria-labelledby="footer-quick-links">
          <h2
            id="footer-quick-links"
            className="text-sm font-semibold text-foreground"
          >
            Quick links
          </h2>
          <ul className="mt-4 grid gap-3">
            {quickLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-labelledby="footer-categories">
          <h2
            id="footer-categories"
            className="text-sm font-semibold text-foreground"
          >
            Waste categories
          </h2>
          {categories.length > 0 ? (
            <ul className="mt-4 grid gap-3">
              {categories.map((category) => (
                <li key={category.id}>
                  <Link
                    href={category.href}
                    className="text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm leading-6 text-muted-foreground">
              Category links will appear when category data is provided.
            </p>
          )}
        </nav>

        <section aria-labelledby="footer-contact">
          <h2
            id="footer-contact"
            className="text-sm font-semibold text-foreground"
          >
            Contact
          </h2>
          <ul className="mt-4 grid gap-3 text-sm">
            <li>
              {siteConfig.contactEmail ? (
                <a
                  href={`mailto:${siteConfig.contactEmail}`}
                  className="text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {siteConfig.contactEmail}
                </a>
              ) : (
                <span className="text-muted-foreground">
                  Email not configured (NEXT_PUBLIC_CONTACT_EMAIL)
                </span>
              )}
            </li>
            <li>
              {siteConfig.contactPhone ? (
                <a
                  href={`tel:${siteConfig.contactPhone}`}
                  className="text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {siteConfig.contactPhone}
                </a>
              ) : (
                <span className="text-muted-foreground">
                  Phone not configured (NEXT_PUBLIC_CONTACT_PHONE)
                </span>
              )}
            </li>
            <li className="pt-1">
              <span className="font-medium text-foreground">Social</span>
              {siteConfig.socialLinks.length > 0 ? (
                <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
                  {siteConfig.socialLinks.map((socialLink) => (
                    <li key={socialLink.label}>
                      <a
                        href={socialLink.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {socialLink.label}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-muted-foreground">
                  Social links are not configured.
                </p>
              )}
            </li>
          </ul>
        </section>
      </div>

      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-5 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>&copy; 2026 NUVYRA. All rights reserved.</p>
          <nav aria-label="Legal">
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              <li>
                <Link
                  href="/privacy-policy"
                  className="transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/terms-and-conditions"
                  className="transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Terms and Conditions
                </Link>
              </li>
            </ul>
          </nav>
        </div>
      </div>
    </footer>
  );
}
