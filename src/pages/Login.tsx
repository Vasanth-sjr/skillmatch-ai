import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/components/AuthProvider";
import { AuthLayout, Field } from "@/components/auth/AuthLayout";
import { Eye, EyeOff } from "lucide-react";

const Login = () => {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();
    const { toast } = useToast();
    const { user, userRole, loading: authLoading } = useAuth();

    // Auto-redirect if already signed in (e.g. after email confirmation)
    useEffect(() => {
        if (!authLoading && user) {
            navigate(userRole === "employer" ? "/hr/dashboard" : "/dashboard", { replace: true });
        }
    }, [user, userRole, authLoading, navigate]);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password,
        });

        if (error) {
            toast({
                title: "Login failed",
                description: error.message,
                variant: "destructive",
            });
        } else {
            toast({ title: "Welcome back!", description: "Login successful." });
            const role = data.user?.user_metadata?.role;
            navigate(role === "employer" ? "/hr/dashboard" : "/dashboard");
        }
        setLoading(false);
    };

    return (
        <AuthLayout
            title="Welcome back"
            subtitle="Sign in to your SkillMatch AI account"
            footer={
                <>
                    Don't have an account?{" "}
                    <Link to="/register" className="text-ink underline underline-offset-4">
                        Create account
                    </Link>
                </>
            }
        >
            <form onSubmit={handleLogin} className="space-y-lg">
                <Field id="email" label="Email">
                    <Input
                        id="email"
                        type="email"
                        autoComplete="email"
                        placeholder="name@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                    />
                </Field>

                <Field id="password" label="Password">
                    <div className="relative">
                        <Input
                            id="password"
                            type={showPassword ? "text" : "password"}
                            autoComplete="current-password"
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
                </Field>

                {/* The label changes while submitting, so the wait is
                    legible to a screen reader as well as visible. */}
                <Button type="submit" className="w-full" disabled={loading}>
                    {loading ? "Signing in…" : "Sign in"}
                </Button>
            </form>
        </AuthLayout>
    );
};

export default Login;
