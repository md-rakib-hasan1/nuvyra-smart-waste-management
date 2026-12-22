"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Dialog } from "radix-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface DashboardNavItem {
  label: string;
  href: string;
  /** `false` marks a section whose backend APIs are not available yet. */
  available: boolean;
  icon: (props: { className?: string }) => ReactNode;
}

/** Initials for the identity avatars (first two words, uppercased). */
export function getInitials(name: string, email: string): string {
  const display = name.trim() || email;
  const initials = display
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  return initials || "?";
}

function navIcon(path: ReactNode) {
  return function NavIcon({ className }: { className?: string }) {
    return (
      <svg
        aria-hidden="true"
        fill="none"
        viewBox="0 0 24 24"
        strokeWidth={1.8}
        stroke="currentColor"
        className={className}
      >
        {path}
      </svg>
    );
  };
}

const OverviewIcon = navIcon(
  <path
    strokeLinecap="round"
    strokeLinejoin="round"
    d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z"
  />,
);

const RequestsIcon = navIcon(
  <path
    strokeLinecap="round"
    strokeLinejoin="round"
    d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
  />,
);

const PickupIcon = navIcon(
  <>
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
    />
    <path strokeLinecap="round" d="M12 8.25v7.5m3.75-3.75h-7.5" />
  </>,
);

const PaymentsIcon = navIcon(
  <path
    strokeLinecap="round"
    strokeLinejoin="round"
    d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Z"
  />,
);

const HistoryIcon = navIcon(
  <path
    strokeLinecap="round"
    strokeLinejoin="round"
    d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
  />,
);

const AssistantIcon = navIcon(
  <>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 3.75 13.9 9.1l5.35 1.9-5.35 1.9L12 18.25l-1.9-5.35-5.35-1.9 5.35-1.9L12 3.75Z" />
    <path strokeLinecap="round" d="m19 15 .85 2.15L22 18l-2.15.85L19 21l-.85-2.15L16 18l2.15-.85L19 15Z" />
  </>,
);

const ProfileIcon = navIcon(
  <path
    strokeLinecap="round"
    strokeLinejoin="round"
    d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.502 20.118a7.5 7.5 0 0 1 14.996 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.498-1.632Z"
  />,
);

const CloseIcon = navIcon(
  <path
    strokeLinecap="round"
    strokeLinejoin="round"
    d="M6 18 18 6M6 6l12 12"
  />,
);

export const SignOutIcon = navIcon(
  <path
    strokeLinecap="round"
    strokeLinejoin="round"
    d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15M18 18l3-3m0 0-3-3m3 3H9"
  />,
);

/**
 * Customer dashboard sections. `available: false` items are rendered as
 * clearly disabled entries (no link) until their backend list APIs exist.
 * Operator/admin dashboards can pass their own `items` to `Sidebar`.
 */
export const customerDashboardNav: DashboardNavItem[] = [
  {
    label: "Overview",
    href: "/dashboard",
    available: true,
    icon: OverviewIcon,
  },
  {
    label: "My Requests",
    href: "/dashboard/requests",
    available: true,
    icon: RequestsIcon,
  },
  {
    label: "Request Pickup",
    href: "/dashboard/requests/new",
    available: true,
    icon: PickupIcon,
  },
  {
    label: "Payments",
    href: "/dashboard/payments",
    available: true,
    icon: PaymentsIcon,
  },
  {
    label: "Collection History",
    href: "/dashboard/history",
    available: true,
    icon: HistoryIcon,
  },
  {
    label: "AI Assistant",
    href: "/dashboard/assistant",
    available: true,
    icon: AssistantIcon,
  },
  {
    label: "Profile",
    href: "/dashboard/profile",
    available: true,
    icon: ProfileIcon,
  },
];

function SidebarBrand() {
  return (
    <Link
      href="/"
      aria-label="NUVYRA home"
      className="inline-flex shrink-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acid-lime focus-visible:ring-offset-2 focus-visible:ring-offset-deep-pine"
    >
      <span
        aria-hidden="true"
        className="grid size-9 place-items-center rounded-xl border border-white/15 bg-white/10"
      >
        <svg viewBox="0 0 40 40" fill="none" className="size-6 text-acid-lime">
          <path
            d="M31.7 7.5C21.2 7.8 12.1 11.1 9.4 19.2c-1.7 5.1 1.1 9.2 5.8 8.8 8.1-.7 14.4-9.4 16.5-20.5Z"
            className="fill-acid-lime/20"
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
          <circle cx="30.6" cy="10" r="2" className="fill-acid-lime" />
        </svg>
      </span>
      <span className="text-base font-bold tracking-[0.14em] text-cloud">
        NUVYRA
      </span>
    </Link>
  );
}

function isDashboardActive(
  pathname: string,
  href: string,
  items: DashboardNavItem[],
): boolean {
  const matches = (candidate: string) =>
    candidate === "/dashboard"
      ? pathname === candidate
      : pathname === candidate || pathname.startsWith(`${candidate}/`);

  if (!matches(href)) {
    return false;
  }

  // The most specific section wins: a deeper exact match (e.g.
  // /dashboard/requests/new → "Request Pickup") suppresses a pure prefix
  // match (→ "My Requests"), so only one item is ever active. An exact
  // match can never be suppressed, because a deeper match cannot also
  // match the exact pathname.
  return !items.some(
    (item) =>
      item.available &&
      item.href !== href &&
      item.href.length > href.length &&
      matches(item.href),
  );
}

function DashboardNav({
  items,
  pathname,
  onNavigate,
}: {
  items: DashboardNavItem[];
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav
      aria-label="Dashboard"
      className="min-h-0 flex-1 overflow-y-auto px-3 py-4"
    >
      <p className="px-3 pb-2 text-[11px] font-semibold tracking-[0.14em] text-cloud/45 uppercase">
        Menu
      </p>
      <ul className="grid gap-1">
        {items.map((item) => {
          if (!item.available) {
            return (
              <li key={item.href}>
                <span
                  aria-disabled="true"
                  className="flex flex-col gap-0.5 rounded-xl px-3 py-2.5 text-cloud/45"
                >
                  <span className="flex items-center gap-3 text-sm">
                    <item.icon className="size-5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="pl-8 text-[10px] font-semibold tracking-[0.12em] text-cloud/55 uppercase">
                    Unavailable
                  </span>
                </span>
              </li>
            );
          }

          const active = isDashboardActive(pathname, item.href, items);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acid-lime focus-visible:ring-offset-2 focus-visible:ring-offset-deep-pine",
                  active
                    ? "bg-white/10 font-medium text-acid-lime"
                    : "text-cloud/75 hover:bg-white/5 hover:text-cloud",
                )}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-acid-lime"
                  />
                )}
                <item.icon className="size-5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function SidebarIdentity({
  user,
  role,
  onLogout,
  logoutPending,
}: {
  user: { name: string; email: string };
  role: "customer" | "operator" | "admin";
  onLogout: () => void;
  logoutPending: boolean;
}) {
  const displayName = user.name.trim() || user.email;
  const initials = getInitials(user.name, user.email);

  return (
    <div className="shrink-0 border-t border-white/10 p-4">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-acid-lime text-sm font-bold text-deep-pine"
        >
          {initials}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-cloud">
            {displayName}
          </p>
          <p className="truncate text-xs text-cloud/60">{user.email}</p>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <Badge variant="secondary" className="border-white/10">
          {role === "operator" ? "Operator" : role === "admin" ? "Admin" : "Customer"}
        </Badge>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onLogout}
          disabled={logoutPending}
          className="text-cloud/70 hover:bg-white/10 hover:text-cloud focus-visible:ring-acid-lime"
        >
          <SignOutIcon className="size-4" />
          <span className="sr-only sm:not-sr-only">
            {logoutPending ? "Logging out…" : "Log out"}
          </span>
        </Button>
      </div>
    </div>
  );
}

function SidebarBody({
  user,
  role,
  items,
  pathname,
  onNavigate,
  onLogout,
  logoutPending,
  headerAction,
}: {
  user: { name: string; email: string };
  role: "customer" | "operator" | "admin";
  items: DashboardNavItem[];
  pathname: string;
  onNavigate?: () => void;
  onLogout: () => void;
  logoutPending: boolean;
  headerAction?: ReactNode;
}) {
  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-3.5">
        <SidebarBrand />
        {headerAction}
      </div>
      <DashboardNav
        items={items}
        pathname={pathname}
        onNavigate={onNavigate}
      />
      <SidebarIdentity
        user={user}
        role={role}
        onLogout={onLogout}
        logoutPending={logoutPending}
      />
    </>
  );
}

/**
 * Off-canvas drawer contents. Mounted only while the dialog is open; the
 * `entered` flag slides it in on the next frame. Radix Dialog supplies
 * Escape-to-close, the focus trap and focus restoration, background
 * `aria-hidden`/pointer blocking, and body scroll locking.
 */
function DrawerLayer({
  user,
  role,
  items,
  pathname,
  onOpenChange,
  onLogout,
  logoutPending,
}: {
  user: { name: string; email: string };
  role: "customer" | "operator" | "admin";
  items: DashboardNavItem[];
  pathname: string;
  onOpenChange: (open: boolean) => void;
  onLogout: () => void;
  logoutPending: boolean;
}) {
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <>
      <Dialog.Overlay
        className={cn(
          "fixed inset-0 z-40 bg-black/50 transition-opacity duration-200 ease-out",
          entered ? "opacity-100" : "opacity-0",
        )}
      />
      <Dialog.Content
        id="dashboard-mobile-navigation"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex h-dvh w-[min(85vw,16rem)] flex-col overflow-hidden border-r border-white/10 bg-deep-pine shadow-2xl outline-none transition-transform duration-200 ease-out",
          entered ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <Dialog.Title className="sr-only">Dashboard menu</Dialog.Title>
        <Dialog.Description className="sr-only">
          Navigate the sections of your NUVYRA dashboard.
        </Dialog.Description>
        <SidebarBody
          user={user}
          role={role}
          items={items}
          pathname={pathname}
          onNavigate={() => onOpenChange(false)}
          onLogout={onLogout}
          logoutPending={logoutPending}
          headerAction={
            <Dialog.Close asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Close navigation menu"
                className="shrink-0 text-cloud hover:bg-white/10 hover:text-cloud focus-visible:ring-acid-lime"
              >
                <CloseIcon className="size-5" />
              </Button>
            </Dialog.Close>
          }
        />
      </Dialog.Content>
    </>
  );
}

export interface SidebarProps {
  /** Verified session identity (only `name`/`email` are displayed). */
  user: { name: string; email: string };
  /** Role label shown in the dashboard identity area. Defaults to customer. */
  role?: "customer" | "operator" | "admin";
  /** Controlled open state of the mobile/tablet drawer. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Defaults to `customerDashboardNav`; operator/admin pass their own. */
  items?: DashboardNavItem[];
  onLogout: () => void;
  logoutPending?: boolean;
}

export function Sidebar({
  user,
  role = "customer",
  open,
  onOpenChange,
  items = customerDashboardNav,
  onLogout,
  logoutPending = false,
}: SidebarProps) {
  const pathname = usePathname();
  const previousPathnameRef = useRef(pathname);

  // Close the drawer when the route changes (covers browser back/forward;
  // nav links close it directly through their onClick as well).
  useEffect(() => {
    if (previousPathnameRef.current === pathname) {
      return;
    }
    previousPathnameRef.current = pathname;
    const frame = requestAnimationFrame(() => {
      onOpenChange(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, onOpenChange]);

  // The persistent sidebar takes over at lg and above; close a drawer that
  // was left open when the viewport crosses that breakpoint.
  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 1024px)");
    function handleDesktop(event: MediaQueryListEvent) {
      if (event.matches) {
        onOpenChange(false);
      }
    }
    mediaQuery.addEventListener("change", handleDesktop);
    return () => mediaQuery.removeEventListener("change", handleDesktop);
  }, [onOpenChange]);

  return (
    <>
      <aside
        aria-label="Dashboard sidebar"
        className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-white/10 bg-deep-pine lg:flex"
      >
        <SidebarBody
          user={user}
          role={role}
          items={items}
          pathname={pathname}
          onLogout={onLogout}
          logoutPending={logoutPending}
        />
      </aside>

      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Portal>
          <DrawerLayer
            user={user}
            role={role}
            items={items}
            pathname={pathname}
            onOpenChange={onOpenChange}
            onLogout={onLogout}
            logoutPending={logoutPending}
          />
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
