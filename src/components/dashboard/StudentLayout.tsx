// Student portal layout.
//
// Every student page used to render `<DashboardSidebar />` itself and
// wrap its own content in `pl-64`, which meant twelve copies of the
// shell to keep in step. They did not stay in step. This is the one
// place it is now defined.

import { ReactNode } from "react";
import { PortalShell } from "@/components/shell/PortalShell";
import { useAuth } from "@/components/AuthProvider";

export function StudentLayout({ children }: { children: ReactNode }) {
  const { profile, user, signOut } = useAuth();

  const name = profile?.full_name?.trim() || profile?.email || user?.email || "Account";

  return (
    <PortalShell
      role="student"
      user={{ name, subline: profile?.headline ?? undefined }}
      onSignOut={signOut}
    >
      {children}
    </PortalShell>
  );
}
