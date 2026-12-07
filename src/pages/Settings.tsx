import { useState } from "react";
import { Link } from "react-router-dom";
import { DashboardSidebar } from "@/components/dashboard/DashboardSidebar";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { AnswerSharingConsent } from "@/components/interviews/AnswerSharingConsent";
import { SettingsIcon, User, Shield, LogOut, ChevronRight, Info } from "lucide-react";

// This page used to present notification, privacy and visibility toggles
// that saved nothing — the Save button fired a "Settings saved" toast and
// wrote no data anywhere. Switches that quietly do nothing are worse than
// absent ones: a user who turns off "profile visibility" believes they
// have. It now shows only settings that genuinely take effect.

export default function Settings() {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const { toast } = useToast();
  const [signingOut, setSigningOut] = useState(false);

  const setAnswerSharing = async (next: boolean) => {
    if (!user) return;
    const { error } = await (supabase as any)
      .from("profiles")
      .update({ share_interview_answers: next })
      .eq("id", user.id);

    if (error) {
      console.error("Couldn't update answer sharing:", error);
      toast({ title: "Couldn't change that setting", description: error.message, variant: "destructive" });
      return;
    }
    await refreshProfile();
    toast({ title: next ? "Answers shared with employers you apply to" : "Answers are private again" });
  };

  return (
    <div className="min-h-screen bg-[--ag-bg]">
      <DashboardSidebar />
      <div className="pl-64 min-h-screen">
        <DashboardHeader />
        <main className="p-6 max-w-3xl space-y-6 pb-12">

          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[--ag-muted] mb-1">Account</p>
            <h1 className="text-3xl font-['Syne'] font-extrabold text-[--ag-text] tracking-tight flex items-center gap-3">
              <SettingsIcon className="h-8 w-8 text-[--ag-accent]" />
              Settings
            </h1>
          </div>

          {/* Account */}
          <section className="bg-[--ag-surface] border border-[--ag-border] p-5 space-y-3">
            <h2 className="font-['Syne'] font-bold text-[--ag-text] text-sm uppercase tracking-wide flex items-center gap-2">
              <User className="h-4 w-4 text-[--ag-accent]" /> Account
            </h2>
            <dl className="space-y-2">
              <div className="flex justify-between gap-4 text-sm">
                <dt className="text-[--ag-muted]">Email</dt>
                <dd className="text-[--ag-text] font-['JetBrains_Mono'] truncate">{profile?.email ?? user?.email ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-4 text-sm">
                <dt className="text-[--ag-muted]">Name</dt>
                <dd className="text-[--ag-text]">{profile?.full_name || "Not set"}</dd>
              </div>
              <div className="flex justify-between gap-4 text-sm">
                <dt className="text-[--ag-muted]">Account type</dt>
                <dd className="text-[--ag-text] capitalize">{profile?.role ?? "student"}</dd>
              </div>
            </dl>
            <Link
              to="/profile"
              className="inline-flex items-center gap-1 text-xs font-bold text-[--ag-accent] hover:underline pt-1"
            >
              Edit your profile <ChevronRight className="h-3 w-3" />
            </Link>
          </section>

          {/* Privacy — this one is real */}
          <section className="space-y-3">
            <h2 className="font-['Syne'] font-bold text-[--ag-text] text-sm uppercase tracking-wide flex items-center gap-2">
              <Shield className="h-4 w-4 text-[--ag-accent]" /> Privacy
            </h2>
            <AnswerSharingConsent
              enabled={Boolean((profile as any)?.share_interview_answers)}
              onChange={setAnswerSharing}
            />
            <p className="text-[11px] text-[--ag-muted] flex items-start gap-1.5">
              <Info className="h-3 w-3 mt-0.5 shrink-0" />
              Your certificates and skill scores are visible to employers you apply to.
              Uploaded certificate files are never shared — employers see only the
              verification result.
            </p>
          </section>

          {/* Session */}
          <section className="bg-[--ag-surface] border border-[--ag-border] p-5">
            <button
              onClick={async () => { setSigningOut(true); await signOut(); }}
              disabled={signingOut}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-bold uppercase tracking-widest border border-[--ag-border] text-[--ag-muted] hover:border-[--ag-danger]/40 hover:text-[--ag-danger] transition-colors disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" /> {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </section>
        </main>
      </div>
    </div>
  );
}
