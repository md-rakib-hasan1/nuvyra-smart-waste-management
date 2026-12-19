"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { Button } from "@/components/ui/button";

export type AuthRole = "customer" | "operator" | "admin";

export interface NavbarUser {
  id: string;
  name: string;
  email: string;
  role: AuthRole;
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
  { label: "Services", href: "/services" },
  { label: "Categories", href: "/waste-categories" },
] as const;

const dashboardDestinations: Record<AuthRole, string> = {
  customer: "/dashboard",
  operator: "/operator/dashboard",
  admin: "/admin/dashboard",
};

function Brand() {
  return (
    <Link
      href="/"
      aria-label="NUVYRA home"
      className="inline-flex shrink-0 items-center gap-2.5 rounded-lg"
    >
      <span
        aria-hidden="true"
        className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-primary to-accent text-lg font-bold text-primary-foreground shadow-sm"
      >
        N
      </span>
      <span className="text-lg font-semibold tracking-tight text-foreground">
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
  const displayName = user.name.trim() || user.email;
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
      className="group relative w-full md:w-auto"
    >
      <summary
        aria-label={`Profile menu for ${displayName}`}
        className="flex min-h-11 w-full cursor-pointer list-none items-center gap-2 rounded-xl px-2 py-1 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background [&::-webkit-details-marker]:hidden md:w-auto"
      >
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground"
        >
          {initials}
        </span>
        <span className="min-w-0 flex-1 md:max-w-36">
          <span className="block truncate text-sm font-medium text-foreground">
            {displayName}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {user.email}
          </span>
        </span>
        <span aria-hidden="true" className="text-xs text-muted-foreground">
          v
        </span>
      </summary>
      <div className="mt-2 grid gap-1 rounded-xl border border-border bg-card p-2 shadow-lg md:absolute md:right-0 md:top-full md:z-50 md:mt-2 md:w-56">
        <div className="border-b border-border px-3 py-2 md:hidden">
          <p className="truncate text-sm font-medium text-foreground">
            {displayName}
          </p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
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
    : "hidden items-center gap-2 md:flex";

  if (!props.user) {
    return (
      <div className={layoutClass}>
        <Button asChild variant="ghost" className="w-full md:w-auto">
          <Link href="/login" onClick={onNavigate}>
            Login
          </Link>
        </Button>
        <Button asChild className="w-full md:w-auto">
          <Link href="/register" onClick={onNavigate}>
            Register
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className={layoutClass}>
      <Button asChild variant="secondary" className="w-full md:w-auto">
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
        profileHref={props.profileHref ?? "/profile"}
        onNavigate={onNavigate}
      />
    </div>
  );
}

export function PublicNavbar(props: PublicNavbarProps = {}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileMenuOpen) {
      return;
    }

    function closeOnEscape(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        mobileMenuButtonRef.current?.focus();
      }
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileMenuOpen]);

  function closeMobileMenu() {
    setMobileMenuOpen(false);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Brand />

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 md:flex"
        >
          {publicLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <AccountControls props={props} />

        <Button
          ref={mobileMenuButtonRef}
          type="button"
          variant="outline"
          size="icon"
          className="md:hidden"
          aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileMenuOpen}
          aria-controls="public-mobile-navigation"
          onClick={() => setMobileMenuOpen((isOpen) => !isOpen)}
        >
          <span aria-hidden="true" className="flex size-5 flex-col justify-center gap-1">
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

      {mobileMenuOpen && (
        <div
          id="public-mobile-navigation"
          className="border-t border-border bg-background px-4 py-4 shadow-lg sm:px-6 md:hidden"
        >
          <nav aria-label="Mobile navigation" className="grid gap-1">
            {publicLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={closeMobileMenu}
                className="flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="mt-3 border-t border-border pt-3">
            <AccountControls
              props={props}
              mobile
              onNavigate={closeMobileMenu}
            />
          </div>
        </div>
      )}
    </header>
  );
}
