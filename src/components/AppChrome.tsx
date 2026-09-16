"use client";

import type { ReactNode } from "react";
import { usePathname } from "@/i18n/routing";

/** Keep the design study isolated while retaining the existing server chrome. */
export function AppChrome({ children, header, footer }: { children: ReactNode; header: ReactNode; footer: ReactNode }) {
  const pathname = usePathname();
  const isPreview = pathname === "/design-preview" || pathname.startsWith("/design-preview/");
  return <>{!isPreview && header}<main className="flex-1">{children}</main>{!isPreview && footer}</>;
}
