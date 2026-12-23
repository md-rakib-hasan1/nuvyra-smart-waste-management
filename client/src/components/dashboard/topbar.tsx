"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { Menu, PanelLeft } from "lucide-react";
import { SignOutIcon, getInitials } from "@/components/dashboard/sidebar";
import { NotificationCenter } from "@/components/dashboard/notification-center";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import type { AuthRole } from "@/components/layout/navbar";

const pageTitles: Record<string, string> = {
  "/admin/dashboard": "Overview",
  "/admin/requests": "Manage Requests",
  "/admin/operators": "Manage Operators",
  "/admin/categories": "Manage Categories",
  "/admin/areas": "Collection Areas",
  "/operator/dashboard": "Overview",
  "/operator/requests": "Assigned Requests",
  "/operator/recycling": "Waste Sorting & Recycling",
  "/dashboard": "Overview",
  "/dashboard/requests": "My Requests",
  "/dashboard/requests/new": "Request Pickup",
  "/dashboard/requests/[id]": "Request Details",
  "/dashboard/payments": "Payments",
  "/dashboard/history": "Collection History",
  "/dashboard/assistant": "AI Assistant",
  "/dashboard/profile": "Profile",
};

function prettifySegment(segment: string): string {
  return segment
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** Current page title: exact match, then longest matching section prefix. */
function resolveTitle(pathname: string): string {
  const exact = pageTitles[pathname];
  if (exact) {
    return exact;
  }

  if (/^\/dashboard\/requests\/[^/]+$/.test(pathname)) {
    return "Request Details";
  }
  if (/^\/dashboard\/payments\/[^/]+$/.test(pathname)) {
    return "Payment Details";
  }
  if (/^\/operator\/requests\/[^/]+$/.test(pathname)) {
    return "Request Details";
  }
  if (/^\/operator\/recycling\/[^/]+$/.test(pathname)) {
    return "Recycling Details";
  }
  if (/^\/admin\/requests\/[^/]+$/.test(pathname)) {
    return "Request Details";
  }
  if (/^\/admin\/operators\/[^/]+$/.test(pathname)) {
    return "Operator Details";
  }
  if (/^\/admin\/categories\/[^/]+$/.test(pathname)) {
    return "Category Details";
  }
  if (/^\/admin\/areas\/[^/]+$/.test(pathname)) {
    return "Collection Area Details";
  }

  const prefixes = Object.keys(pageTitles)
    .filter((href) => href !== "/dashboard" && pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length);
  const match = prefixes[0];
  if (match) {
    return pageTitles[match];
  }

  const lastSegment = pathname.split("/").filter(Boolean).pop();
  return lastSegment ? prettifySegment(lastSegment) : "Dashboard";
}

/** Ancestors of the current page (the current page is the `<h1>`). */
function resolveBreadcrumb(pathname: string): string[] {
  const segments = pathname.split("/").filter(Boolean);
  const isOperatorRoute = pathname.startsWith("/operator/");
  const isAdminRoute = pathname.startsWith("/admin/");
  const root = isOperatorRoute
    ? "/operator"
    : isAdminRoute
      ? "/admin"
      : "/dashboard";
  const crumbs = [
    isOperatorRoute ? "Operator" : isAdminRoute ? "Admin" : "Dashboard",
  ];
  let accumulated = root;

  for (const segment of segments.slice(1)) {
    accumulated += `/${segment}`;
    crumbs.push(pageTitles[accumulated] ?? prettifySegment(segment));
  }

  return crumbs.slice(0, -1);
}

export interface TopbarProps {
  /** Verified session identity (only `name`/`email` are displayed). */
  user: { name: string; email: string; image?: string | null };
  /** Whether the mobile drawer is open (mirrored on the menu button). */
  menuOpen: boolean;
  role: AuthRole;
  /** Desktop sidebar collapsed state. */
  sidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  onOpenMenu: () => void;
  onLogout: () => void;
  logoutPending: boolean;
}

export function Topbar({
  user,
  menuOpen,
  role,
  sidebarCollapsed = false,
  onToggleSidebar,
  onOpenMenu,
  onLogout,
  logoutPending,
}: TopbarProps) {
  const pathname = usePathname();
  const title = resolveTitle(pathname);
  const parents = resolveBreadcrumb(pathname);
  const displayName = user.name.trim() || "User";
  const initials = getInitials(user.name, user.email);

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
      <div className="flex min-h-16 items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="shrink-0 lg:hidden"
          aria-label="Open navigation menu"
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? "dashboard-mobile-navigation" : undefined}
          onClick={onOpenMenu}
        >
          <Menu aria-hidden="true" className="size-5" />
        </Button>

        {onToggleSidebar && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            data-slot="sidebar-trigger"
            className="hidden shrink-0 lg:inline-flex"
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!sidebarCollapsed}
            aria-controls="dashboard-desktop-sidebar"
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={onToggleSidebar}
          >
            <PanelLeft aria-hidden="true" className="size-5" />
          </Button>
        )}

        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-muted-foreground">
            {parents.length > 0 ? parents.join(" / ") : "Dashboard"}
          </p>
          <h1 className="truncate text-base font-semibold text-foreground sm:text-lg">
            {title}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <ThemeToggle />
          <NotificationCenter role={role} />
          <span
            aria-hidden="true"
            className="relative hidden size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-sm font-semibold text-secondary-foreground sm:grid"
          >
            {user.image ? (
              <Image src={user.image} alt="" fill sizes="36px" className="object-cover" unoptimized />
            ) : initials}
          </span>
          <span className="sr-only text-sm font-medium text-foreground md:not-sr-only md:block md:max-w-40 md:truncate">
            {displayName}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onLogout}
            disabled={logoutPending}
            aria-label={logoutPending ? "Logging out" : "Log out"}
          >
            <SignOutIcon className="size-4" />
            <span className="sr-only sm:not-sr-only">
              {logoutPending ? "Logging outâ€¦" : "Log out"}
            </span>
          </Button>
        </div>
      </div>
    </header>
  );
}

