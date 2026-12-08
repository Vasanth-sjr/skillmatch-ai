import { useState } from "react";
import { Link } from "react-router-dom";
import { DashboardLayout } from "@/components/hr/DashboardLayout";
import { useAuth } from "@/components/AuthProvider";
import { Building2, User, ChevronRight, Info } from "lucide-react";
import { PageHeader, Card, DefinitionList, SignOutButton } from "@/components/ds/Primitives";

// This page previously offered profile fields, notification switches,
// two-factor authentication, theme and language pickers, and Slack and
// email integrations. None of them were wired to anything: there was no
// state, no handler and no backend call on the page at all, and the Save
// Changes button had no onClick. Offering a 2FA toggle that does nothing
// is a security claim the product cannot honour, so the page now shows
// only what actually exists.

export default function Settings() {
  const { user, profile, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  return (
    <DashboardLayout>
      <div className="max-w-3xl">
        <PageHeader
          title="Settings"
          subtitle="Your account and organisation details"
        />

        <div className="space-y-md">
          <Card className="space-y-md">
            <h2 className="text-title-lg text-ink flex items-center gap-2">
              <User aria-hidden="true" className="h-4 w-4 text-portal-text" /> Account
            </h2>
            <DefinitionList
              rows={[
                { label: "Email", value: profile?.email ?? user?.email ?? null, mono: true },
                { label: "Name", value: profile?.full_name || null },
                { label: "Account type", value: profile?.role === "student" ? "Student" : "Employer" },
              ]}
            />
          </Card>

          <Card className="space-y-md">
            <h2 className="text-title-lg text-ink flex items-center gap-2">
              <Building2 aria-hidden="true" className="h-4 w-4 text-portal-text" /> Organisation
            </h2>
            <DefinitionList
              rows={[
                { label: "Company", value: profile?.company_name || null },
                { label: "Industry", value: profile?.company_industry || null },
                { label: "Size", value: profile?.company_size || null },
              ]}
            />
            <Link
              to="/hr/profile"
              className="inline-flex items-center gap-1 text-label-md text-ink underline underline-offset-4"
            >
              Edit company details <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
          </Card>

          <p className="text-body-sm text-muted-foreground flex items-start gap-1.5">
            <Info aria-hidden="true" className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            Candidate data you can see is limited to people who applied to your own
            postings. Uploaded certificate files are never shared with employers —
            you see the verification result only.
          </p>

          <Card>
            <SignOutButton
              pending={signingOut}
              onSignOut={async () => { setSigningOut(true); await signOut(); }}
            />
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
