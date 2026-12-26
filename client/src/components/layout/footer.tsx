import Link from "next/link";
import { siteConfig } from "@/config/site";
import { FooterCategoryLinks } from "@/components/layout/footer-category-links";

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
  { label: "Our Services", href: "/services" },
  { label: "Waste Categories", href: "/waste-categories" },
] as const;

export function PublicFooter() {
  return (
    <footer className="border-t border-border bg-card text-card-foreground">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr] lg:px-8">
        <section aria-labelledby="footer-brand">
          <Link
            href="/"
            aria-label="NUVYRA home"
            className="inline-flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          >
            <span
              aria-hidden="true"
              className="grid size-11 place-items-center rounded-2xl border border-border bg-secondary/60 shadow-sm"
            >
              <svg
                viewBox="0 0 40 40"
                fill="none"
                className="size-7 text-primary"
              >
                <path
                  d="M31.7 7.5C21.2 7.8 12.1 11.1 9.4 19.2c-1.7 5.1 1.1 9.2 5.8 8.8 8.1-.7 14.4-9.4 16.5-20.5Z"
                  className="fill-primary/10"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path
                  d="M9 32.5c4.2-6.5 10.5-12.5 19.4-18.7M16.2 25.4c-.5-1.7-.5-3.3-.1-4.9m6.7.1c1.8.1 3.3.8 4.7 1.9"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <path
                  d="M8 16.2a13.6 13.6 0 0 1 4.1-6.8"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <path
                  d="m9.1 8.8 3.4.1-.9 3.2"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="30.6" cy="10" r="2" className="fill-accent" />
              </svg>
            </span>
            <span id="footer-brand" className="text-lg font-bold tracking-[0.14em] sm:text-xl">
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
          <FooterCategoryLinks />
        </nav>

                <section aria-labelledby="footer-contact">
          <h2
            id="footer-contact"
            className="text-sm font-semibold text-foreground"
          >
            Contact
          </h2>

          <ul className="mt-4 grid gap-3 text-sm">
            {siteConfig.contactEmail ? (
              <li>
                <a
                  href={`mailto:${siteConfig.contactEmail}`}
                  className="text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {siteConfig.contactEmail}
                </a>
              </li>
            ) : null}

            {siteConfig.contactPhone ? (
              <li>
                <a
                  href={`tel:${siteConfig.contactPhone}`}
                  className="text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {siteConfig.contactPhone}
                </a>
              </li>
            ) : null}
          </ul>

          <div className="mt-4 flex items-center gap-3">
            {siteConfig.socialLinks.map((social) => (
              <a
                key={social.label}
                href={social.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Visit NUVYRA on ${social.label}`}
                className="grid size-9 place-items-center rounded-full border border-border text-muted-foreground transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="size-[18px]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  {social.label === "Facebook" ? (
                    <path
                      d="M14 8h3V4h-3a5 5 0 0 0-5 5v3H6v4h3v4h4v-4h3l1-4h-4V9a1 1 0 0 1 1-1Z"
                      fill="currentColor"
                      stroke="none"
                    />
                  ) : social.label === "Instagram" ? (
                    <>
                      <rect x="3" y="3" width="18" height="18" rx="5" />
                      <circle cx="12" cy="12" r="4" />
                      <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" />
                    </>
                  ) : social.label === "LinkedIn" ? (
                    <>
                      <path
                        d="M7 9v10M7 5.5v.1M11 19v-6a3 3 0 0 1 6 0v6M11 9v10"
                        strokeWidth="2.2"
                      />
                    </>
                  ) : null}
                </svg>
              </a>
            ))}
          </div>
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
