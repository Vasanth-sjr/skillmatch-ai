import { useState } from "react";
import { Link } from "react-router-dom";
import { StudentLayout } from "@/components/dashboard/StudentLayout";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { AnswerSharingConsent } from "@/components/interviews/AnswerSharingConsent";
import { User, Shield, ChevronRight, Info } from "lucide-react";
import { PageHeader, Card, DefinitionList, SignOutButton } from "@/components/ds/Primitives";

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
    <StudentLayout>
      <div className="max-w-3xl">
        <PageHeader
          title="Settings"
          subtitle="Only settings that actually take effect appear here"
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
                { label: "Account type", value: profile?.role === "employer" ? "Employer" : "Student" },
              ]}
            />
            <Link
              to="/profile"
              className="inline-flex items-center gap-1 text-label-md text-ink underline underline-offset-4"
            >
              Edit your profile <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
          </Card>

          <section className="space-y-sm">
            <h2 className="text-title-lg text-ink flex items-center gap-2">
              <Shield aria-hidden="true" className="h-4 w-4 text-portal-text" /> Privacy
            </h2>
            <AnswerSharingConsent
              enabled={Boolean((profile as any)?.share_interview_answers)}
              onChange={setAnswerSharing}
            />
            <p className="text-body-sm text-muted-foreground flex items-start gap-1.5">
              <Info aria-hidden="true" className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              Your certificates and skill scores are visible to employers you apply to.
              Uploaded certificate files are never shared — employers see only the
              verification result.
            </p>
          </section>

          <Card>
            <SignOutButton
              pending={signingOut}
              onSignOut={async () => { setSigningOut(true); await signOut(); }}
            />
          </Card>
        </div>
      </div>
    </StudentLayout>
  );
}
