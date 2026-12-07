import { Link } from "react-router-dom";
import { SkillMatchLogo } from "@/components/SkillMatchLogo";
import { Github } from "lucide-react";

// Every link here used to be href="#": twelve nav entries across Product,
// Company and Support, plus three social icons, none of which went
// anywhere. Dead links in a footer read as an unfinished site, so this
// now lists only destinations that exist.

const REPO_URL = "https://github.com/Vasanth-sjr/skillmatch-ai";

export function Footer() {
  return (
    <footer className="bg-canvas border-t border-hairline py-12">
      <div className="container mx-auto px-4">
        <div className="grid md:grid-cols-3 gap-8">
          <div>
            <SkillMatchLogo size="sm" />
            <p className="text-sm text-muted-foreground mt-3 max-w-xs">
              Skill profiles backed by verified evidence, not self-declaration.
            </p>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              aria-label="View the source on GitHub"
              className="inline-flex p-2 mt-4 bg-surface border border-hairline text-muted-foreground hover:bg-portal-tint hover:text-portal-text hover:border-hairline transition-all"
            >
              <Github className="h-4 w-4" />
            </a>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-ink mb-4">Platform</h4>
            <ul className="space-y-2">
              <li>
                <a href="#features" className="text-sm text-muted-foreground hover:text-portal-text transition-colors">
                  Features
                </a>
              </li>
              <li>
                <Link to="/register" className="text-sm text-muted-foreground hover:text-portal-text transition-colors">
                  For job seekers
                </Link>
              </li>
              <li>
                <Link to="/register" className="text-sm text-muted-foreground hover:text-portal-text transition-colors">
                  For employers
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-ink mb-4">Account</h4>
            <ul className="space-y-2">
              <li>
                <Link to="/login" className="text-sm text-muted-foreground hover:text-portal-text transition-colors">
                  Sign in
                </Link>
              </li>
              <li>
                <Link to="/register" className="text-sm text-muted-foreground hover:text-portal-text transition-colors">
                  Create an account
                </Link>
              </li>
              <li>
                <a href={REPO_URL} target="_blank" rel="noreferrer" className="text-sm text-muted-foreground hover:text-portal-text transition-colors">
                  Source code
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-hairline mt-8 pt-8 text-center">
          <p className="text-xs text-muted-foreground">
            © {new Date().getFullYear()} SkillMatch. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
