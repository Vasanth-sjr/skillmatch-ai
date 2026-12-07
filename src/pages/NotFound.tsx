import { useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas">
      <div className="text-center">
        <h1 className="mb-4 text-6xl font-semibold text-ink">404</h1>
        <p className="mb-6 text-xl text-muted-foreground">Oops! Page not found</p>
        <a href="/" className="px-6 py-3 border border-ink text-portal-text hover:bg-portal-tint font-semibold text-sm transition-colors">
          Return to Home
        </a>
      </div>
    </div>
  );
};

export default NotFound;
