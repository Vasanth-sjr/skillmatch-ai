import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { User, Session } from "@supabase/supabase-js";
import { useNavigate } from "react-router-dom";
import { SkillMatchLogo } from "@/components/SkillMatchLogo";
import { ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { aOrAn } from "@/lib/design/presentation";

export type UserRole = "student" | "employer" | "admin";

export interface UserProfile {
    id: string;
    full_name: string | null;
    email: string | null;
    role: UserRole;
    bio: string | null;
    location: string | null;
    skills: string[];
    avatar_url: string | null;
    headline: string | null;
    linkedin_url: string | null;
    github_url: string | null;
    portfolio_url: string | null;
    education: Array<{
        id?: string;
        degree: string;
        fieldOfStudy?: string;
        institution: string;
        year?: string;
        startYear?: string;
        endYear?: string;
    }>;
    experience: Array<{
        id?: string;
        title: string;
        company: string;
        duration?: string;
        startMonth?: string;
        startYear?: string;
        endMonth?: string;
        endYear?: string;
        current?: boolean;
        description?: string;
    }>;
    company_name: string | null;
    company_industry: string | null;
    company_size: string | null;
    company_website: string | null;
    company_description: string | null;
    career_goal: string | null;
    career_status: string | null;
}

interface AuthContextType {
    user: User | null;
    session: Session | null;
    loading: boolean;
    userRole: UserRole;
    profile: UserProfile | null;
    profileComplete: boolean;
    refreshProfile: () => Promise<void>;
    signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    session: null,
    loading: true,
    userRole: "student",
    profile: null,
    profileComplete: false,
    refreshProfile: async () => {},
    signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

function resolveRole(user: User | null): UserRole {
    const raw = user?.user_metadata?.role as string | undefined;
    if (raw === "employer" || raw === "admin") return raw;
    return "student";
}

function checkProfileComplete(profile: UserProfile | null, role: UserRole): boolean {
    if (!profile) return false;
    if (role === "employer") return !!profile.company_name;
    // student: just needs a career goal selected
    return !!profile.career_goal;
}

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [session, setSession] = useState<Session | null>(null);
    const [loading, setLoading] = useState(true);
    const [profile, setProfile] = useState<UserProfile | null>(null);

    const fetchProfile = async (userId: string) => {
        // Retry on transient failures (e.g. session/token not fully attached
        // yet right after a hard refresh) so a one-off blip doesn't bounce a
        // fully-onboarded user back into the onboarding flow.
        for (let attempt = 0; attempt < 3; attempt++) {
            const { data, error } = await supabase
                .from("profiles")
                .select("*")
                .eq("id", userId)
                .single();
            if (data) { setProfile(data as UserProfile); return; }
            if (error && attempt < 2) await new Promise(r => setTimeout(r, 400));
        }
    };

    const refreshProfile = async () => {
        if (user) await fetchProfile(user.id);
    };

    useEffect(() => {
        // onAuthStateChange fires on mount (INITIAL_SESSION) + on every auth change.
        // MUST stay synchronous — calling supabase.from() here causes a deadlock
        // because the auth client holds an internal lock while firing this callback.
        const { data: { subscription } } = supabase.auth.onAuthStateChange(
            (event, session) => {
                setSession(session);
                setUser(session?.user ?? null);
                if (!session?.user) {
                    setProfile(null);
                    setLoading(false);
                }
                // If there IS a user: the profile-fetch effect below will clear loading
            }
        );

        return () => subscription.unsubscribe();
    }, []);

    // Fetch profile whenever the logged-in user changes.
    // Runs outside the auth lock so supabase.from() is safe here.
    useEffect(() => {
        if (user?.id) {
            setLoading(true);
            fetchProfile(user.id).finally(() => setLoading(false));
        }
    }, [user?.id]);

    const signOut = async () => {
        await supabase.auth.signOut();
        setUser(null);
        setSession(null);
        setProfile(null);
    };

    const userRole = resolveRole(user);
    const profileComplete = checkProfileComplete(profile, userRole);

    return (
        <AuthContext.Provider value={{
            user, session, loading,
            userRole, profile, profileComplete,
            refreshProfile, signOut,
        }}>
            {children}
        </AuthContext.Provider>
    );
}

export function ProtectedRoute({
    children,
    requiredRole,
    skipOnboardingCheck = false,
}: {
    children: ReactNode;
    requiredRole?: UserRole;
    skipOnboardingCheck?: boolean;
}) {
    const { user, loading, userRole, profileComplete, signOut } = useAuth();
    const navigate = useNavigate();

    useEffect(() => {
        if (loading) return;
        if (!user) { navigate("/login", { replace: true }); return; }

        // Redirect to onboarding if profile incomplete (unless already on onboarding)
        if (!skipOnboardingCheck && !profileComplete) {
            const dest = userRole === "employer" ? "/onboarding/employer" : "/onboarding/jobseeker";
            navigate(dest, { replace: true });
            return;
        }
    }, [user, loading, profileComplete, skipOnboardingCheck, userRole, navigate]);

    if (loading) {
        return (
            <div role="status" aria-live="polite" className="min-h-screen flex items-center justify-center bg-canvas">
                <div className="flex flex-col items-center gap-lg">
                    <SkillMatchLogo size="md" iconOnly />
                    <div aria-hidden="true" className="h-[1px] w-[120px] bg-hairline overflow-hidden">
                        <div className="h-full w-full animate-shimmer" />
                    </div>
                    <span className="sr-only">Signing you in…</span>
                </div>
            </div>
        );
    }

    if (!user) return null;

    // Wrong portal — show access-denied screen
    if (requiredRole && userRole !== requiredRole) {
        const myPortalName = userRole === "employer" ? "employer portal" : "job seeker portal";
        const myPortalPath = userRole === "employer" ? "/hr/dashboard" : "/dashboard";
        const registeredAs = userRole === "student" ? "job seeker" : "employer";

        return (
            <div className="min-h-screen flex items-center justify-center bg-canvas p-lg">
                <div className="w-full max-w-sm text-center">
                    <SkillMatchLogo className="h-8 mx-auto mb-xl" />

                    <span
                        aria-hidden="true"
                        className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-attention-bg mb-lg"
                    >
                        <ShieldOff className="h-7 w-7 text-attention" />
                    </span>

                    <h1 className="text-page-title-mobile text-ink">This is the other portal</h1>
                    {/* aOrAn, because this read "a Employer". */}
                    <p className="mt-sm text-body-md text-muted-foreground leading-relaxed">
                        You are signed in as {aOrAn(registeredAs)}{" "}
                        <span className="text-ink">{registeredAs}</span>, so this side of
                        SkillMatch isn't yours to open. Nothing is wrong with your account.
                    </p>

                    <div className="mt-lg space-y-sm">
                        <Button className="w-full" onClick={() => navigate(myPortalPath, { replace: true })}>
                            Go to your {myPortalName}
                        </Button>
                        <Button
                            variant="outline"
                            className="w-full"
                            onClick={async () => { await signOut(); navigate("/login", { replace: true }); }}
                        >
                            Sign out and use another account
                        </Button>
                    </div>
                </div>
            </div>
        );
    }

    if (!skipOnboardingCheck && !profileComplete) return null;

    return <>{children}</>;
}
