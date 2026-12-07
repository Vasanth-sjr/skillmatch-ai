// Employer portal layout.
//
// A thin adapter over PortalShell: it supplies the role, the signed-in
// user and the employer's own search. Keeping the shell shared is what
// stops the two portals drifting apart — they did, and some pages ended
// up with a truncated sidebar.

import { ReactNode } from "react";
import { PortalShell } from "@/components/shell/PortalShell";
import { useAuth } from "@/components/AuthProvider";
import { GlobalSearch } from "./GlobalSearch";
import { useUnreviewedCount } from "./useUnreviewedCount";

interface DashboardLayoutProps {
  children: ReactNode;
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const { profile, user, signOut } = useAuth();

  const name = profile?.full_name?.trim() || profile?.email || user?.email || "Account";
  const unreviewed = useUnreviewedCount(user?.id);

  return (
    <PortalShell
      role="employer"
      user={{ name, subline: profile?.company_name ?? undefined }}
      counts={{ candidates: unreviewed }}
      onSignOut={signOut}
      // The employer has a real cross-entity search, so it replaces the
      // shell's navigation-only fallback.
      search={<GlobalSearch />}
    >
      {children}
    </PortalShell>
  );
}
