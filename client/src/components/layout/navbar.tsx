"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";

export type AuthRole = "customer" | "operator" | "admin";

export interface NavbarUser {
  id: string;
  name: string;
  email: string;
  role: AuthRole;
  image: string | null;
}

export type PublicNavbarProps =
  | {
      user?: null;
      onLogout?: never;
      profileHref?: never;
    }
  | {
      user: NavbarUser;
      onLogout: () => void;
      profileHref?: string;
    };

const publicLinks = [
  { label: "Home", href: "/" },
  { label: "About Us", href: "/about" },
  { label: "Our Services", href: "/services" },
  { label: "Waste Categories", href: "/waste-categories" },
] as const;

function isPublicLinkActive(pathname: string, href: string) {
  return pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
}
const dashboardDestinations: Record<AuthRole, string> = {
  customer: "/dashboard",
  operator: "/operator/dashboard",
  admin: "/admin/dashboard",
};

const profileDestinations: Record<AuthRole, string> = {
  customer: "/dashboard/profile",
  operator: "/operator/profile",
  admin: "/admin/profile",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Validates GET `/api/auth/get-session` data, which returns `null` or
 * `{ session, user }`. Returns `null` for a missing/invalid response, a blank
 * `id`/`name`/`email`, or an unknown role.
 */
function parseNavbarUser(data: unknown): NavbarUser | null {
  if (!isRecord(data) || !isRecord(data.user)) {
    return null;
  }

  const { id, name, email, role, image } = data.user;
  if (
    typeof id !== "string" ||
    id.trim().length === 0 ||
    typeof name !== "string" ||
    name.trim().length === 0 ||
    typeof email !== "string" ||
    email.trim().length === 0
  ) {
    return null;
  }

  if (role !== "customer" && role !== "operator" && role !== "admin") {
    return null;
  }

  return { id, name, email, role, image: typeof image === "string" && image.trim() ? image : null };
}

function Brand() {
  return (
    <Link
      href="/"
      aria-label="NUVYRA home"
      className="inline-flex shrink-0 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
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
      <span className="text-lg font-bold tracking-[0.14em] text-foreground sm:text-xl">
        NUVYRA
      </span>
    </Link>
  );
}

function ProfileMenu({
  user,
  onLogout,
  profileHref,
  onNavigate,
}: {
  user: NavbarUser;
  onLogout: () => void;
  profileHref: string;
  onNavigate?: () => void;
}) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const displayName = user.name.trim();
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  function closeOnEscape(event: ReactKeyboardEvent<HTMLDetailsElement>) {
    if (event.key !== "Escape" || !detailsRef.current?.open) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    detailsRef.current.open = false;
    detailsRef.current.querySelector("summary")?.focus();
  }

  function closeMenu() {
    if (detailsRef.current) {
      detailsRef.current.open = false;
    }
    onNavigate?.();
  }

  return (
    <details
      ref={detailsRef}
      onKeyDown={closeOnEscape}
      className="group relative w-full lg:w-auto"
    >
      <summary
        aria-label={`Profile menu for ${displayName}`}
        className="flex min-h-11 w-full cursor-pointer list-none items-center gap-2 rounded-xl px-2 py-1 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background [&::-webkit-details-marker]:hidden lg:w-auto"
      >
        <span className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-sm font-semibold text-secondary-foreground">
          {user.image ? (
            <Image src={user.image} alt="" fill sizes="36px" className="object-cover" unoptimized />
          ) : initials}
        </span>
        <span className="min-w-0 flex-1 lg:max-w-36">
          <span className="block truncate text-sm font-medium text-foreground">
            {displayName}
          </span>
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
          fill="none"
        >
          <path
            d="m4 6 4 4 4-4"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </summary>
      <div className="mt-2 grid gap-1 rounded-xl border border-border bg-card p-2 shadow-lg lg:absolute lg:right-0 lg:top-full lg:z-50 lg:mt-2 lg:w-56">
        <div className="border-b border-border px-3 py-2 lg:hidden">
          <p className="truncate text-sm font-medium text-foreground">
            {displayName}
          </p>
        </div>
        <Link
          href={profileHref}
          onClick={closeMenu}
          className="min-h-10 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Profile
        </Link>
        <button
          type="button"
          onClick={() => {
            closeMenu();
            onLogout();
          }}
          className="min-h-10 rounded-lg px-3 py-2 text-left text-sm text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Logout
        </button>
      </div>
    </details>
  );
}

function AccountControls({
  props,
  mobile = false,
  onNavigate,
}: {
  props: PublicNavbarProps;
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const layoutClass = mobile
    ? "flex flex-col gap-2"
    : "hidden items-center gap-2 lg:flex";

  if (!props.user) {
    return (
      <div className={layoutClass}>
        <Button asChild variant="ghost" className="w-full lg:w-auto">
          <Link href="/login" onClick={onNavigate}>
            Login
          </Link>
        </Button>
        <Button asChild className="w-full lg:w-auto">
          <Link href="/register" onClick={onNavigate}>
            Register
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className={layoutClass}>
      <Button asChild variant="secondary" className="w-full lg:w-auto">
        <Link
          href={dashboardDestinations[props.user.role]}
          onClick={onNavigate}
        >
          Dashboard
        </Link>
      </Button>
      <ProfileMenu
        user={props.user}
        onLogout={props.onLogout}
        profileHref={props.profileHref ?? profileDestinations[props.user.role]}
        onNavigate={onNavigate}
      />
    </div>
  );
}

export function PublicNavbar(props: PublicNavbarProps = {}) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sessionUser, setSessionUser] = useState<NavbarUser | null>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const firstMobileLinkRef = useRef<HTMLAnchorElement>(null);
  const restoreToggleFocusOnCloseRef = useRef(false);
  const logoutPendingRef = useRef(false);

  useEffect(() => {
    if (!mobileMenuOpen) {
      if (restoreToggleFocusOnCloseRef.current) {
        restoreToggleFocusOnCloseRef.current = false;
        mobileMenuButtonRef.current?.focus();
      }
      return;
    }

    firstMobileLinkRef.current?.focus();

    function closeOnEscape(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        restoreToggleFocusOnCloseRef.current = true;
        setMobileMenuOpen(false);
      }
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileMenuOpen]);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      // No saved token: remain logged out.
      return;
    }

    let cancelled = false;

    async function loadSession(sessionToken: string) {
      try {
        const data = await apiFetch("/api/auth/get-session", {
          token: sessionToken,
        });
        if (cancelled) {
          return;
        }

        const user = parseNavbarUser(data);
        if (user) {
          setSessionUser(user);
        } else {
          // Authoritative null/invalid session: drop the stale token.
          clearAuthToken();
        }
      } catch {
        // Network/API failure: keep the saved token, stay logged out, and
        // never surface raw server errors.
      }
    }

    void loadSession(token);

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    if (logoutPendingRef.current) {
      return;
    }

    logoutPendingRef.current = true;

    try {
      await apiFetch("/api/auth/sign-out", {
        method: "POST",
        token: getAuthToken() ?? undefined,
        body: {},
        credentials: "include",
      });
      toast.success("Signed out", {
        description: "You have been signed out.",
      });
    } catch {
      toast.error("Sign-out failed", {
        description:
          "We could not reach NUVYRA. Check your connection and try again.",
      });
    } finally {
      logoutPendingRef.current = false;
      // Always clear local auth state, even when the request failed.
      clearAuthToken();
      setSessionUser(null);
    }
  }

  function closeMobileMenu() {
    setMobileMenuOpen(false);
  }

  // An explicitly supplied user always wins over the internally fetched one.
  const accountProps: PublicNavbarProps = props.user
    ? props
    : sessionUser
      ? { user: sessionUser, onLogout: handleLogout }
      : { user: null };

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:gap-4 sm:px-6 lg:px-8">
        <Brand />

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-0.5 lg:flex"
        >
          {publicLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isPublicLinkActive(pathname, link.href) ? "page" : undefined}
              className={`rounded-lg px-2.5 py-2 text-sm font-medium transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:px-3 ${
                isPublicLinkActive(pathname, link.href)
                  ? "bg-secondary text-secondary-foreground"
                  : "text-muted-foreground"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle />
          <AccountControls props={accountProps} />

          <Button
            ref={mobileMenuButtonRef}
            type="button"
            variant="outline"
            size="icon"
            className="lg:hidden"
            aria-label={
              mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"
            }
            aria-expanded={mobileMenuOpen}
            aria-controls="public-mobile-navigation"
            onClick={() => setMobileMenuOpen((isOpen) => !isOpen)}
          >
            <span
              aria-hidden="true"
              className="flex size-5 flex-col justify-center gap-1"
            >
              <span
                className={`h-0.5 w-full rounded bg-current transition-transform ${
                  mobileMenuOpen ? "translate-y-1.5 rotate-45" : ""
                }`}
              />
              <span
                className={`h-0.5 w-full rounded bg-current transition-opacity ${
                  mobileMenuOpen ? "opacity-0" : ""
                }`}
              />
              <span
                className={`h-0.5 w-full rounded bg-current transition-transform ${
                  mobileMenuOpen ? "-translate-y-1.5 -rotate-45" : ""
                }`}
              />
            </span>
          </Button>
        </div>
      </div>

      <div
        id="public-mobile-navigation"
        hidden={!mobileMenuOpen}
        inert={!mobileMenuOpen}
        className={`border-t border-border bg-background px-4 py-4 shadow-lg sm:px-6 lg:hidden ${
          mobileMenuOpen ? "" : "hidden"
        }`}
      >
          <nav aria-label="Mobile navigation" className="grid gap-1">
            {publicLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                ref={link.href === publicLinks[0].href ? firstMobileLinkRef : undefined}
                onClick={closeMobileMenu}
                aria-current={isPublicLinkActive(pathname, link.href) ? "page" : undefined}
                className={`flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  isPublicLinkActive(pathname, link.href)
                    ? "bg-secondary text-secondary-foreground"
                    : "text-foreground"
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="mt-3 border-t border-border pt-3">
            <AccountControls
              props={accountProps}
              mobile
              onNavigate={closeMobileMenu}
            />
          </div>
      </div>
    </header>
  );
}

