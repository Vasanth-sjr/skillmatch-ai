import { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/components/AuthProvider";
import { Eye, EyeOff, UserPlus, Mail, CheckCircle, ShieldCheck } from "lucide-react";

const Register = () => {
    const [searchParams] = useSearchParams();
    const urlRole = searchParams.get("role") === "employer" ? "employer" : "student";

    const [fullName, setFullName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [role, setRole] = useState<"student" | "employer">(urlRole);
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();
    const { toast } = useToast();
    const { user, userRole, loading: authLoading } = useAuth();
    const [emailSent, setEmailSent] = useState(false);
    const [otp, setOtp] = useState("");
    const [verifying, setVerifying] = useState(false);
    const [resending, setResending] = useState(false);

    // If already logged in (e.g. arrived via email confirmation link), send to correct portal
    useEffect(() => {
        if (!authLoading && user) {
            navigate(userRole === "employer" ? "/hr/dashboard" : "/dashboard", { replace: true });
        }
    }, [user, userRole, authLoading, navigate]);

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();

        if (password !== confirmPassword) {
            toast({
                title: "Passwords don't match",
                description: "Please make sure your passwords match.",
                variant: "destructive",
            });
            return;
        }

        if (password.length < 6) {
            toast({
                title: "Password too short",
                description: "Password must be at least 6 characters.",
                variant: "destructive",
            });
            return;
        }

        setLoading(true);

        const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: {
                    full_name: fullName,
                    role: role,
                },
            },
        });

        if (error) {
            // A failed confirmation email aborts the whole signup —
            // Supabase rolls the user back rather than leaving an
            // unconfirmed account behind, so nothing was created and
            // there is nothing for the user to clean up.
            //
            // Raw Supabase wording ("Error sending confirmation email")
            // reads like the user mistyped something, so they retry the
            // same details and fail identically. It is a server-side mail
            // configuration problem and the message should say so.
            const deliveryFailed = /sending.*email|smtp|email.*(not sent|failed)/i.test(error.message);

            toast({
                title: deliveryFailed ? "Couldn't send your confirmation email" : "Registration failed",
                description: deliveryFailed
                    ? "Your account wasn't created — this is an email setup problem on our side, not something you did. Retrying with the same details will fail the same way."
                    : error.message,
                variant: "destructive",
            });
        } else if (data.session) {
            // Email confirmation is disabled — user is signed in immediately
            toast({ title: "Welcome!", description: "Account created successfully." });
            navigate(role === "employer" ? "/hr/dashboard" : "/dashboard", { replace: true });
        } else {
            // Email confirmation required
            toast({
                title: "Account created!",
                description: "Please check your email to confirm your account.",
            });
            setEmailSent(true);
        }
        setLoading(false);
    };

    const handleVerifyOtp = async (e: React.FormEvent) => {
        e.preventDefault();
        setVerifying(true);

        const { error } = await supabase.auth.verifyOtp({
            email,
            token: otp,
            type: "signup",
        });

        if (error) {
            toast({ title: "Invalid or expired code", description: error.message, variant: "destructive" });
        } else {
            toast({ title: "Verified!", description: "Your account is confirmed." });
            navigate(role === "employer" ? "/onboarding/employer" : "/onboarding/jobseeker", { replace: true });
        }
        setVerifying(false);
    };

    const handleResendOtp = async () => {
        setResending(true);
        const { error } = await supabase.auth.resend({ type: "signup", email });
        if (error) {
            toast({ title: "Couldn't resend code", description: error.message, variant: "destructive" });
        } else {
            toast({ title: "Code resent", description: `Check ${email} for a new 6-digit code.` });
        }
        setResending(false);
    };

    return (
        <AuthLayout
            title="Join SkillMatch AI"
            subtitle="Create your account and start matching on evidence"
            footer={
                <>
                    Already have an account?{" "}
                    <Link to="/login" className="text-ink underline underline-offset-4">
                        Sign in
                    </Link>
                </>
            }
        >
            <div>
                    {emailSent ? (
                        <div className="rounded-card border border-hairline bg-canvas p-lg text-center space-y-lg">
                            <div className="mx-auto h-14 w-14 rounded-full bg-surface border border-hairline flex items-center justify-center">
                                <Mail className="h-6 w-6 stroke-[1.5] text-ink" />
                            </div>
                            <div>
                                <h2 className="text-title-lg text-ink">Enter your code</h2>
                                <p className="text-body-md text-muted-foreground max-w-sm mx-auto mt-2">
                                    We sent a 6-digit code to <strong className="text-ink [overflow-wrap:anywhere]">{email}</strong>.
                                    Enter it below — no need to open your inbox.
                                </p>
                            </div>

                            <form onSubmit={handleVerifyOtp} className="space-y-4">
                                <Input
                                    type="text"
                                    inputMode="numeric"
                                    autoComplete="one-time-code"
                                    maxLength={6}
                                    placeholder="123456"
                                    value={otp}
                                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                                    required
                                    className="h-14 text-center text-mono-kpi tracking-[0.4em] font-mono"
                                />
                                <Button
                                    type="submit"
                                    disabled={verifying || otp.length !== 6}
                                    className="w-full"
                                >
                                    {verifying ? "Verifying…" : "Verify and continue"}
                                </Button>
                            </form>

                            <div className="flex items-center justify-center flex-wrap gap-1.5 text-body-sm text-muted-foreground pt-2">
                                Didn't get it? Check spam, or
                                <button
                                    type="button"
                                    onClick={handleResendOtp}
                                    disabled={resending}
                                    className="text-ink underline underline-offset-4 disabled:text-muted-foreground"
                                >
                                    {resending ? "sending…" : "resend code"}
                                </button>
                            </div>

                            <button
                                type="button"
                                onClick={() => { setEmailSent(false); setOtp(""); }}
                                className="text-body-sm text-muted-foreground hover:text-ink transition-colors duration-state-change"
                            >
                                ← Use a different email
                            </button>
                        </div>
                    ) : (
                        <form onSubmit={handleRegister} className="space-y-5">
                            <div className="space-y-2">
                                <Label htmlFor="fullName" className="text-label-md text-ink">Full Name</Label>
                                <Input
                                    id="fullName"
                                    type="text"
                                    placeholder="John Doe"
                                    value={fullName}
                                    onChange={(e) => setFullName(e.target.value)}
                                    required
                                    
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="email" className="text-label-md text-ink">Email</Label>
                                <Input
                                    id="email"
                                    type="email"
                                    placeholder="name@example.com"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    required
                                    
                                />
                            </div>

                            {/* Role selection */}
                            <div className="space-y-2">
                                <span className="block text-label-md text-ink">I am a</span>
                                <div className="grid grid-cols-2 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setRole("student")}
                                        aria-pressed={role === "student"}
                                        className={`h-11 rounded-full border text-label-lg transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student focus-visible:ring-offset-2 ${role === "student"
                                            ? "border-student bg-student text-on-student"
                                            : "border-hairline bg-surface text-ink hover:bg-surface-subtle"
                                            }`}
                                    >
                                        Student
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setRole("employer")}
                                        aria-pressed={role === "employer"}
                                        className={`h-11 rounded-full border text-label-lg transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-employer focus-visible:ring-offset-2 ${role === "employer"
                                            ? "border-employer bg-employer text-on-employer"
                                            : "border-hairline bg-surface text-ink hover:bg-surface-subtle"
                                            }`}
                                    >
                                        Employer
                                    </button>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="password" className="text-label-md text-ink">Password</Label>
                                <div className="relative">
                                    <Input
                                        id="password"
                                        type={showPassword ? "text" : "password"}
                                        placeholder="••••••••"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        required
                                        className="pr-11"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        aria-label={showPassword ? "Hide password" : "Show password"}
                                        aria-pressed={showPassword}
                                        className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center h-9 w-9 rounded-full text-muted-foreground hover:text-ink hover:bg-surface-subtle transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                                    >
                                        {showPassword ? <EyeOff className="h-5 w-5 stroke-[1.5]" /> : <Eye className="h-5 w-5 stroke-[1.5]" />}
                                    </button>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="confirmPassword" className="text-label-md text-ink">Confirm Password</Label>
                                <div className="relative">
                                    <Input
                                        id="confirmPassword"
                                        type={showConfirm ? "text" : "password"}
                                        autoComplete="new-password"
                                        placeholder="••••••••"
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        required
                                        className="pr-11"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowConfirm(!showConfirm)}
                                        aria-label={showConfirm ? "Hide password" : "Show password"}
                                        aria-pressed={showConfirm}
                                        className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center h-9 w-9 rounded-full text-muted-foreground hover:text-ink hover:bg-surface-subtle transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                                    >
                                        {showConfirm ? <EyeOff className="h-5 w-5 stroke-[1.5]" /> : <Eye className="h-5 w-5 stroke-[1.5]" />}
                                    </button>
                                </div>
                            </div>

                            <Button
                                type="submit"
                                className="w-full"
                                disabled={loading}
                            >
                                {loading ? "Creating account…" : "Create account"}
                            </Button>
                        </form>
                    )}

            </div>
        </AuthLayout>
    );
};

export default Register;
