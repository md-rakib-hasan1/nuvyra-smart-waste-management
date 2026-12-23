"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import type { AuthRole } from "@/components/layout/navbar";
import {
  Sidebar,
  type DashboardNavItem,
} from "@/components/dashboard/sidebar";
import { Topbar } from "@/components/dashboard/topbar";

export const SIDEBAR_COLLAPSED_STORAGE_KEY = "nuvyra.sidebar.collapsed";

const sidebarListeners = new Set<() => void>();

function notifySidebarListeners() {
  for (const listener of sidebarListeners) {
    listener();
  }
}

function readSidebarCollapsed(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function subscribeToSidebarCollapsed(callback: () => void): () => void {
  sidebarListeners.add(callback);

  function handleStorage(event: StorageEvent) {
    if (event.key === null || event.key === SIDEBAR_COLLAPSED_STORAGE_KEY) {
      callback();
    }
  }

  window.addEventListener("storage", handleStorage);
  return () => {
    sidebarListeners.delete(callback);
    window.removeEventListener("storage", handleStorage);
  };
}

export function useSidebarCollapsed() {
  const collapsed = useSyncExternalStore(
    subscribeToSidebarCollapsed,
    readSidebarCollapsed,
    () => false,
  );

  const toggleCollapsed = useCallback(() => {
    const next = !readSidebarCollapsed();
    try {
      window.localStorage.setItem(
        SIDEBAR_COLLAPSED_STORAGE_KEY,
        String(next),
      );
    } catch {
      // Ignore storage failures when blocked in private mode.
    }
    notifySidebarListeners();
  }, []);

  return { collapsed, toggleCollapsed };
}

export interface DashboardShellProps {
  user: { name: string; email: string; image?: string | null };
  role: AuthRole;
  items?: DashboardNavItem[];
  drawerOpen: boolean;
  onDrawerOpenChange: (open: boolean) => void;
  onLogout: () => void;
  logoutPending: boolean;
  children: ReactNode;
}

export function DashboardShell({
  user,
  role,
  items,
  drawerOpen,
  onDrawerOpenChange,
  onLogout,
  logoutPending,
  children,
}: DashboardShellProps) {
  const { collapsed, toggleCollapsed } = useSidebarCollapsed();
  const [displayUser, setDisplayUser] = useState(user);

  useEffect(() => {
    function handleProfileUpdated(event: Event) {
      const detail = (event as CustomEvent<{
        name?: string;
        image?: string | null;
      }>).detail;
      if (!detail) return;
      setDisplayUser((current) => ({
        ...current,
        ...(typeof detail.name === "string" ? { name: detail.name } : {}),
        ...(typeof detail.image === "string" || detail.image === null
          ? { image: detail.image }
          : {}),
      }));
    }
    window.addEventListener("nuvyra:profile-updated", handleProfileUpdated);
    return () => {
      window.removeEventListener("nuvyra:profile-updated", handleProfileUpdated);
    };
  }, []);

  return (
    <div className="flex min-h-dvh w-full overflow-x-clip">
      <Sidebar
        user={displayUser}
        role={role}
        items={items}
        open={drawerOpen}
        onOpenChange={onDrawerOpenChange}
        collapsed={collapsed}
        onToggleCollapse={toggleCollapsed}
        onLogout={onLogout}
        logoutPending={logoutPending}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          user={displayUser}
          menuOpen={drawerOpen}
          role={role}
          sidebarCollapsed={collapsed}
          onToggleSidebar={toggleCollapsed}
          onOpenMenu={() => onDrawerOpenChange(true)}
          onLogout={onLogout}
          logoutPending={logoutPending}
        />
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}


