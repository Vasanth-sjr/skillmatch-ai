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
    <div className="relative max-w-sm flex-1" ref={containerRef}>
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground pointer-events-none" />
      <input
        ref={inputRef}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => { if (query.trim().length >= 2) setIsOpen(true); }}
        onKeyDown={(e) => { if (e.key === "Escape") setIsOpen(false); }}
        placeholder="Search your candidates and jobs…"
        className={cn(
          "w-full bg-canvas border border-hairline text-ink text-sm",
          "pl-9 pr-9 py-2 focus:outline-none focus:border-ink",
          "placeholder:text-muted-foreground",
        )}
      />

      {isSearching && (
        <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
      )}

      {isOpen && query.trim().length >= 2 && (
        <div className="absolute w-full mt-1 bg-surface border border-hairline shadow-lg overflow-hidden z-50">
          {!isSearching && !hasResults ? (
            <p className="p-4 text-center text-xs text-muted-foreground">
              Nothing matching “{query}” in your candidates or jobs.
            </p>
          ) : (
            <div className="max-h-[350px] overflow-y-auto">
              {Object.entries(results).map(([category, items]) => (
                <div key={category}>
                  <p className="px-3 py-1.5 text-[10px] font-semibold text-muted-foreground bg-canvas border-b border-hairline">
                    {category}
                  </p>
                  <ul className="divide-y divide-hairline">
                    {items.map((item) => (
                      <li key={item.id}>
                        <button
                          onClick={() => openHit(item.href)}
                          className="w-full text-left px-3 py-2 hover:bg-surface-subtle transition-colors"
                        >
                          <span className="block text-sm text-ink font-medium truncate">
                            {item.title}
                          </span>
                          {item.subtitle && (
                            <span className="block text-[11px] text-muted-foreground truncate">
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
