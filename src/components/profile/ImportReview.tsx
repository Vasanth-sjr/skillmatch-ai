// The review step shared by every profile importer.
//
// Extracted from the LinkedIn panel when the resume importer arrived.
// Two copies would drift, and the rules this encodes — duplicates
// unticked by default, nothing applied until confirmed — are exactly
// the part that must not differ between import sources.

import { Check, X } from "lucide-react";
import { MergeItem } from "@/lib/linkedin/mergePlan";
import { cn } from "@/lib/utils";

export function PlanSection({ title, items, onToggle, note, compact }: {
  title: string;
  items: MergeItem<any>[];
  onToggle: (index: number) => void;
  note?: string;
  compact?: boolean;
}) {
  if (items.length === 0) return null;
  const selected = items.filter(i => i.selected).length;

  return (
    <Section title={`${title} (${selected}/${items.length})`} note={note}>
      <div className={cn(compact && "flex flex-wrap gap-1.5")}>
        {items.map((item, i) =>
          compact ? (
            <button
              key={i}
              onClick={() => onToggle(i)}
              className={cn(
                "text-[11px] px-2 py-0.5 border transition-colors",
                item.selected
                  ? "bg-[--ag-accent]/10 border-[--ag-accent]/40 text-[--ag-accent]"
                  : "bg-[--ag-bg] border-[--ag-border] text-[--ag-muted] line-through",
              )}
              title={item.duplicate ? "Already on your profile" : undefined}
            >
              {item.label}
            </button>
          ) : (
            <Row
              key={i}
              label={item.label}
              sublabel={item.sublabel}
              selected={item.selected}
              duplicate={item.duplicate}
              onToggle={() => onToggle(i)}
            />
          ),
        )}
      </div>
    </Section>
  );
}

export function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[--ag-muted] mb-1">{title}</p>
      {note && <p className="text-[11px] text-[--ag-muted] mb-1.5">{note}</p>}
      {children}
    </div>
  );
}

export function Row({ label, sublabel, selected, duplicate, onToggle }: {
  label: string; sublabel: string; selected: boolean; duplicate: boolean; onToggle: () => void;
}) {
  return (
    <button
      onClick={onToggle}
      className="w-full flex items-start gap-2 py-1.5 text-left border-b border-[--ag-border] last:border-0"
    >
      <span className={cn(
        "w-4 h-4 border flex items-center justify-center shrink-0 mt-0.5",
        selected ? "bg-[--ag-accent] border-[--ag-accent]" : "border-[--ag-border]",
      )}>
        {selected ? <Check className="h-3 w-3 text-white" /> : <X className="h-2.5 w-2.5 text-[--ag-muted]" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-xs truncate", selected ? "text-[--ag-text]" : "text-[--ag-muted]")}>
          {label}
        </span>
        {sublabel && <span className="block text-[11px] text-[--ag-muted] truncate">{sublabel}</span>}
      </span>
      {duplicate && (
        <span className="text-[10px] text-[--ag-muted] border border-[--ag-border] px-1 py-0.5 shrink-0">
          already added
        </span>
      )}
    </button>
  );
}
