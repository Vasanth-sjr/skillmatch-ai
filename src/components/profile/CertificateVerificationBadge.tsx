// Renders the outcome of a certificate verification.
//
// The five states are deliberately distinct. "Couldn't check" and
// "Unconfirmed" are NOT softened versions of "Invalid" — they mean we
// genuinely don't know, and the UI says so rather than implying doubt
// about the credential. Only "Invalid" asserts the issuer denied it.

import { BadgeCheck, ShieldX, ShieldQuestion, ShieldAlert, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { VerificationStatus } from "@/lib/certificates/verifyCertificate";
import { cn } from "@/lib/utils";

export type BadgeState = VerificationStatus | "checking" | "unchecked";

const PRESENTATION: Record<string, { label: string; icon: React.ElementType; classes: string }> = {
  verified: {
    label: "Verified",
    icon: BadgeCheck,
    classes: "bg-surface-subtle border-hairline text-ink",
  },
  invalid: {
    label: "Invalid",
    icon: ShieldX,
    classes: "bg-attention-bg border-attention-border text-attention",
  },
  inconclusive: {
    label: "Unconfirmed",
    icon: ShieldQuestion,
    classes: "bg-attention-bg border-attention-border text-attention",
  },
  unreachable: {
    label: "Couldn't check",
    icon: ShieldAlert,
    classes: "bg-surface-subtle border-hairline text-muted-foreground",
  },
  unsupported: {
    label: "Manual check only",
    icon: ShieldQuestion,
    classes: "bg-surface-subtle border-hairline text-muted-foreground",
  },
  unchecked: {
    label: "Not checked",
    icon: ShieldQuestion,
    classes: "bg-surface-subtle border-hairline text-muted-foreground",
  },
};

export function CertificateVerificationBadge({
  state, message, manualUrl, issuerLabel, onRecheck,
}: {
  state: BadgeState;
  message?: string;
  manualUrl: string | null;
  issuerLabel: string;
  onRecheck?: () => void;
}) {
  if (state === "checking") {
    return (
      <div className="flex items-center gap-1.5 mt-1.5 text-xs text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin" />
        <span>Checking with {issuerLabel}…</span>
      </div>
    );
  }

  const p = PRESENTATION[state] ?? PRESENTATION.unchecked;
  const Icon = p.icon;

  return (
    <div className="mt-1.5 space-y-1">
      <div className="flex items-center gap-2 flex-wrap">
        <span className={cn(
          "inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold  border",
          p.classes,
        )}>
          <Icon className="h-3 w-3" /> {p.label}
        </span>

        {manualUrl && (
          <a
            href={manualUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-portal-text hover:underline"
          >
            Check for yourself <ExternalLink className="h-2.5 w-2.5" />
          </a>
        )}

        {onRecheck && state !== "unsupported" && (
          <button
            onClick={onRecheck}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-portal-text transition-colors"
          >
            <RefreshCw className="h-2.5 w-2.5" /> Re-check
          </button>
        )}
      </div>

      {message && <p className="text-[11px] text-muted-foreground">{message}</p>}
    </div>
  );
}
