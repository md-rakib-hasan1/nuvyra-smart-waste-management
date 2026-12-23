"use client";

import { Suspense } from "react";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { PublicFooter } from "@/components/layout/footer";
import { PublicNavbar } from "@/components/layout/navbar";

/**
 * Public chrome (navbar + footer) is hidden on the customer dashboard and its
 * nested routes. The dashboard renders its own shell instead.
 */

function isDashboardPath(pathname: string): boolean {
  return (
    pathname === "/dashboard" ||
    pathname.startsWith("/dashboard/") ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/operator" ||
    pathname.startsWith("/operator/")
  );
}


function ChromeSwitch({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  if (isDashboardPath(pathname)) {
    return <>{children}</>;
  }

  return (
    <>
      <PublicNavbar />
      {children}
      <PublicFooter />
    </>
  );
}

/**
 * Wraps every route in the public site chrome while suppressing it on
 * `/dashboard/*`. The pathname-dependent switch lives behind a Suspense
 * boundary so future dynamic routes can still be prerendered (per the Next.js
 * `usePathname` guidance); on today's static routes it never suspends.
 */
export function SiteChrome({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<>{children}</>}>
      <ChromeSwitch>{children}</ChromeSwitch>
    </Suspense>
  );
}
