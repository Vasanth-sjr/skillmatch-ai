import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Loader2 } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { searchWorkspace, SearchResults } from "@/lib/hrSearch";
import { cn } from "@/lib/utils";

export function GlobalSearch() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [results, setResults] = useState<SearchResults>({});
  const [isOpen, setIsOpen] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Debounced so typing doesn't fire a query per keystroke.
  useEffect(() => {
    if (query.trim().length < 2) {
      setResults({});
      setIsOpen(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await searchWorkspace(user?.id, query);
        if (cancelled) return;
        setResults(res);
        setIsOpen(true);
      } catch (e) {
        console.error("Workspace search failed:", e);
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 300);

    return () => { cancelled = true; clearTimeout(timer); };
  }, [query, user?.id]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // The sidebar's "Quick Search" button focuses this input.
  useEffect(() => {
    const handleFocusSearch = () => inputRef.current?.focus();
    window.addEventListener("focus-global-search", handleFocusSearch);
    return () => window.removeEventListener("focus-global-search", handleFocusSearch);
  }, []);

  const openHit = (href: string) => {
    setIsOpen(false);
    setQuery("");
    navigate(href);
  };

  const hasResults = Object.values(results).some(list => list.length > 0);

  return (
    <div className="relative w-full min-w-0" ref={containerRef}>
      <Search aria-hidden="true" className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground pointer-events-none" />
      <input
        ref={inputRef}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => { if (query.trim().length >= 2) setIsOpen(true); }}
        onKeyDown={(e) => { if (e.key === "Escape") setIsOpen(false); }}
        placeholder="Search your candidates and jobs…"
        aria-label="Search your candidates and jobs"
        className={cn(
          "w-full h-11 rounded-input border border-hairline bg-canvas",
          "pl-10 pr-10 text-body-md text-ink placeholder:text-muted-foreground",
          "transition-colors duration-state-change focus:outline-none focus:border-ink",
          "focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
        )}
      />

      {isSearching && (
        <Loader2 aria-hidden="true" className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
      )}

      {isOpen && query.trim().length >= 2 && (
        <div className="absolute w-full mt-2 rounded-card border border-hairline bg-surface shadow-lg overflow-hidden z-50">
          {!isSearching && !hasResults ? (
            <p className="p-md text-center text-body-sm text-muted-foreground">
              Nothing matching “{query}” in your candidates or jobs.
            </p>
          ) : (
            <div className="max-h-[350px] overflow-y-auto">
              {Object.entries(results).map(([category, items]) => (
                <div key={category}>
                  <p className="px-md py-1.5 text-label-md text-muted-foreground bg-surface-subtle">
                    {category}
                  </p>
                  <ul className="divide-y divide-hairline">
                    {items.map((item) => (
                      <li key={item.id}>
                        <button
                          onClick={() => openHit(item.href)}
                          className="w-full text-left px-md py-sm transition-colors duration-state-change hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-inset"
                        >
                          <span className="block text-title-md text-ink truncate">
                            {item.title}
                          </span>
                          {item.subtitle && (
                            <span className="block text-body-sm text-muted-foreground truncate">
                              {item.subtitle}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
