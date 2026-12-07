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
    <footer className="bg-[--ag-bg] border-t border-[--ag-border] py-12">
      <div className="container mx-auto px-4">
        <div className="grid md:grid-cols-3 gap-8">
          <div>
            <SkillMatchLogo size="sm" />
            <p className="text-sm text-[--ag-muted] mt-3 max-w-xs">
              Skill profiles backed by verified evidence, not self-declaration.
            </p>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              aria-label="View the source on GitHub"
              className="inline-flex p-2 mt-4 bg-[--ag-surface] border border-[--ag-border] text-[--ag-muted] hover:bg-[--ag-accent-dim] hover:text-[--ag-accent] hover:border-[--ag-accent]/50 transition-all"
            >
              <Github className="h-4 w-4" />
            </a>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[--ag-text] mb-4">Platform</h4>
            <ul className="space-y-2">
              <li>
                <a href="#features" className="text-sm text-[--ag-muted] hover:text-[--ag-accent] transition-colors">
                  Features
                </a>
              </li>
              <li>
                <Link to="/register" className="text-sm text-[--ag-muted] hover:text-[--ag-accent] transition-colors">
                  For job seekers
                </Link>
              </li>
              <li>
                <Link to="/register" className="text-sm text-[--ag-muted] hover:text-[--ag-accent] transition-colors">
                  For employers
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[--ag-text] mb-4">Account</h4>
            <ul className="space-y-2">
              <li>
                <Link to="/login" className="text-sm text-[--ag-muted] hover:text-[--ag-accent] transition-colors">
                  Sign in
                </Link>
              </li>
              <li>
                <Link to="/register" className="text-sm text-[--ag-muted] hover:text-[--ag-accent] transition-colors">
                  Create an account
                </Link>
              </li>
              <li>
                <a href={REPO_URL} target="_blank" rel="noreferrer" className="text-sm text-[--ag-muted] hover:text-[--ag-accent] transition-colors">
                  Source code
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-[--ag-border] mt-8 pt-8 text-center">
          <p className="text-xs text-[--ag-muted]">
            © {new Date().getFullYear()} SkillMatch. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
