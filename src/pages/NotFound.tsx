import { useLocation, Link } from "react-router-dom";
import { useEffect } from "react";
import { SkillMatchLogo } from "@/components/SkillMatchLogo";
import { Button } from "@/components/ui/button";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-lg">
      <div className="w-full max-w-md text-center">
        <Link to="/" className="inline-block mb-xl" aria-label="SkillMatch AI home">
          <SkillMatchLogo className="h-8 mx-auto" />
        </Link>

        <p className="font-mono text-mono-kpi-mobile text-muted-foreground">404</p>
        <h1 className="mt-sm text-page-title-mobile sm:text-page-title text-ink">
          This page doesn't exist
        </h1>
        {/* Says which path failed. The old copy was "Oops! Page not
            found", which tells someone who mistyped a URL nothing about
            what they mistyped. */}
        <p className="mt-sm text-body-md text-muted-foreground [overflow-wrap:anywhere]">
          Nothing is served at <span className="font-mono text-mono-score text-ink">{location.pathname}</span>.
        </p>

        <div className="mt-lg flex items-center justify-center gap-sm flex-wrap">
          <Button asChild><Link to="/">Back to home</Link></Button>
          <Button variant="outline" asChild><Link to="/dashboard">Go to dashboard</Link></Button>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
