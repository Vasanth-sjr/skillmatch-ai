// Opt-in control for showing interview answers to employers.
//
// Placed on the Mock Interviews page rather than buried in Settings,
// because consent asked in context is meaningfully more informed than a
// checkbox someone ticks months earlier next to unrelated preferences.
// The person deciding is looking at the answers the decision covers.
//
// Default is OFF and stays OFF until deliberately changed. Nobody should
// discover after the fact that what they wrote as practice was shown to
// a recruiter — so the copy states plainly who can see it and what the
// limits are, rather than nudging toward yes.

import { useState } from "react";
import { Eye, EyeOff, Loader2, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ds/Primitives";

// ── THE WORDING IS FIXED ──────────────────────────────────────────────
//
// §9 of the design brief requires this component's copy to carry over
// verbatim. It is a consent notice: it states who can read what, and
// rewording it to fit a type scale would change what the student is
// agreeing to. Only the type, spacing and radii below are new.

export function AnswerSharingConsent({
  enabled, onChange,
}: {
  enabled: boolean;
  onChange: (next: boolean) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);

  const toggle = async () => {
    setSaving(true);
    try {
      await onChange(!enabled);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className={cn(enabled && "border-ink")}>
      <div className="flex items-start gap-md flex-wrap">
        <span aria-hidden="true" className="shrink-0 mt-0.5">
          {enabled
            ? <Eye className="h-4 w-4 text-portal-text" />
            : <EyeOff className="h-4 w-4 text-muted-foreground" />}
        </span>

        <div className="flex-1 min-w-0">
          <p className="text-title-md text-ink">
            {enabled ? "Employers can read your answers" : "Your answers are private"}
          </p>
          <p className="mt-1 text-body-sm text-muted-foreground">
            {enabled
              ? "Employers you've applied to can read what you wrote. No one else can — not other employers, not other candidates."
              : "Only you can see what you wrote. Employers see the skill score derived from it, never the text."}
          </p>

          <p className="mt-sm text-body-sm text-muted-foreground flex items-start gap-1.5">
            <Info aria-hidden="true" className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            Your written reasoning is the strongest evidence you have — a recruiter
            can judge it directly instead of trusting a number. Sharing is entirely
            your choice, and you can switch it off again at any time.
          </p>
        </div>

        <button
          type="button"
          onClick={toggle}
          disabled={saving}
          aria-pressed={enabled}
          className={cn(
            "shrink-0 inline-flex items-center justify-center h-10 px-4 rounded-cta text-label-lg",
            "transition-colors duration-state-change",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
            saving && "opacity-50 cursor-wait",
            enabled
              ? "bg-surface border border-hairline text-ink hover:border-attention-border hover:text-attention"
              : "bg-ink text-surface",
          )}
        >
          {saving
            ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
            : enabled ? "Stop sharing" : "Share answers"}
        </button>
      </div>
    </Card>
  );
}
