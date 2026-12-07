import { useState } from "react";
import { Link } from "react-router-dom";
import { DashboardLayout } from "@/components/hr/DashboardLayout";
import { useAuth } from "@/components/AuthProvider";
import { Settings as SettingsIcon, Building2, User, LogOut, ChevronRight, Info } from "lucide-react";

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
      <div className="space-y-6 max-w-3xl">

        <div>
          <h1 className="text-2xl font-semibold text-ink flex items-center gap-2">
            <SettingsIcon className="h-6 w-6 text-portal-text" /> Settings
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">Your account and organisation details</p>
        </div>

        {/* Account */}
        <section className="bg-surface border border-hairline p-5 space-y-3">
          <h2 className="font-semibold text-ink text-sm flex items-center gap-2">
            <User className="h-4 w-4 text-portal-text" /> Account
          </h2>
          <dl className="space-y-2">
            <div className="flex justify-between gap-4 text-sm">
              <dt className="text-muted-foreground">Email</dt>
              <dd className="text-ink font-mono truncate">{profile?.email ?? user?.email ?? "—"}</dd>
            </div>
            <div className="flex justify-between gap-4 text-sm">
              <dt className="text-muted-foreground">Name</dt>
              <dd className="text-ink">{profile?.full_name || "Not set"}</dd>
            </div>
            <div className="flex justify-between gap-4 text-sm">
              <dt className="text-muted-foreground">Account type</dt>
              <dd className="text-ink capitalize">{profile?.role ?? "employer"}</dd>
            </div>
          </dl>
        </section>

        {/* Organisation */}
        <section className="bg-surface border border-hairline p-5 space-y-3">
          <h2 className="font-semibold text-ink text-sm flex items-center gap-2">
            <Building2 className="h-4 w-4 text-portal-text" /> Organisation
          </h2>
          <dl className="space-y-2">
            <div className="flex justify-between gap-4 text-sm">
              <dt className="text-muted-foreground">Company</dt>
              <dd className="text-ink">{profile?.company_name || "Not set"}</dd>
            </div>
            <div className="flex justify-between gap-4 text-sm">
              <dt className="text-muted-foreground">Industry</dt>
              <dd className="text-ink">{profile?.company_industry || "Not set"}</dd>
            </div>
            <div className="flex justify-between gap-4 text-sm">
              <dt className="text-muted-foreground">Size</dt>
              <dd className="text-ink">{profile?.company_size || "Not set"}</dd>
            </div>
          </dl>
          <Link
            to="/hr/profile"
            className="inline-flex items-center gap-1 text-xs font-semibold text-portal-text hover:underline pt-1"
          >
            Edit company details <ChevronRight className="h-3 w-3" />
          </Link>
        </section>

        <p className="text-[11px] text-muted-foreground flex items-start gap-1.5">
          <Info className="h-3 w-3 mt-0.5 shrink-0" />
          Candidate data you can see is limited to people who applied to your own
          postings. Uploaded certificate files are never shared with employers —
          you see the verification result only.
        </p>

        {/* Session */}
        <section className="bg-surface border border-hairline p-5">
          <button
            onClick={async () => { setSigningOut(true); await signOut(); }}
            disabled={signingOut}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold border border-hairline text-muted-foreground hover:border-attention-border hover:text-attention transition-colors disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" /> {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </section>
      </div>
    </DashboardLayout>
  );
}
