import { useState, useEffect } from "react";
import { StudentLayout } from "@/components/dashboard/StudentLayout";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { LEARNING_RESOURCES, LearningResource, ResourceType } from "@/data/learningResources";
import { CAREER_PATHS, CareerPathKey } from "@/data/careerPaths";
import { cn } from "@/lib/utils";
import {
  GraduationCap, Youtube, Users, Code2, Wrench, BookOpen, ExternalLink,
} from "lucide-react";
import { PageHeader, Card, FilterPill, Tag, Select } from "@/components/ds/Primitives";
import { EmptyState } from "@/components/ds/States";
import { pluralize } from "@/lib/design/presentation";

const TYPE_ICONS: Record<ResourceType, typeof BookOpen> = {
  Course:    GraduationCap,
  YouTube:   Youtube,
  Community: Users,
  Practice:  Code2,
  Book:      BookOpen,
  Tool:      Wrench,
};

// One treatment for all six types. The icon and the word already name
// the kind of resource; the old per-type colours were brand colours
// (YouTube red, a purple for communities) carried over from a dark theme
// — on white they rendered as near-black blocks.

function ResourceCard({ r, onOpen }: { r: LearningResource; onOpen: (r: LearningResource) => void }) {
  const Icon = TYPE_ICONS[r.type];
  return (
    <Card className="flex flex-col gap-sm hover:border-portal transition-colors duration-state-change">
      <div className="flex items-center justify-between gap-sm">
        <div className="flex items-center gap-2 flex-wrap">
          <Tag>
            <Icon aria-hidden="true" className="h-3 w-3" /> {r.type}
          </Tag>
          <Tag className={r.free ? "bg-portal-tint" : undefined}>
            {r.free ? "Free" : "Paid"}
          </Tag>
        </div>
        <span className="shrink-0 font-mono text-mono-score text-muted-foreground">{r.level}</span>
      </div>

      <div>
        <h3 className="text-title-lg text-ink leading-snug">{r.title}</h3>
        <p className="mt-0.5 font-mono text-mono-score text-muted-foreground">{r.platform}</p>
      </div>

      <p className="flex-1 text-body-sm text-muted-foreground leading-relaxed">{r.description}</p>

      <div className="flex flex-wrap gap-1.5">
        {r.tags.slice(0, 4).map(tag => <Tag key={tag}>{tag}</Tag>)}
      </div>

      <a
        href={r.url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => onOpen(r)}
        className={cn(
          "flex items-center justify-center gap-2 h-10 rounded-cta",
          "bg-ink text-surface text-label-lg",
          "hover:brightness-125 transition-[filter] duration-state-change",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
        )}
      >
        Open resource <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
      </a>
    </Card>
  );
}

const ALL_FILTERS: (ResourceType | "All")[] = [
  "All", "Course", "YouTube", "Practice", "Community", "Tool", "Book",
];

const Learning = () => {
  const { user, profile } = useAuth();
  const [selectedPath, setSelectedPath] = useState<CareerPathKey>(
    (profile?.career_goal as CareerPathKey) || "frontend_dev",
  );
  const [typeFilter, setTypeFilter] = useState<ResourceType | "All">("All");

  useEffect(() => {
    if (profile?.career_goal) {
      setSelectedPath(profile.career_goal as CareerPathKey);
    }
  }, [profile?.career_goal]);

  // Fire-and-forget: records engagement for AMSCE's Learning Activity
  // Analyzer. Doesn't block the resource opening in its new tab.
  const logEngagement = (r: LearningResource) => {
    if (!user) return;
    (supabase as any).from("learning_resource_engagement").insert({
      user_id: user.id,
      resource_id: r.id,
      career_path: selectedPath,
      skill_tags: r.tags,
      engaged_at: new Date().toISOString(),
    }).then(({ error }: { error: any }) => {
      if (error) console.error("Failed to log learning resource engagement:", error);
    });
  };

  const resources = LEARNING_RESOURCES[selectedPath] || [];
  const filtered  = typeFilter === "All" ? resources : resources.filter(r => r.type === typeFilter);
  const freeCount = resources.filter(r => r.free).length;
  const pathInfo  = CAREER_PATHS[selectedPath];

  return (
    <StudentLayout>
      <PageHeader
        title="Learning resources"
        subtitle={`${freeCount} of ${pluralize(resources.length, "resource")} are free`}
      />

      <div className="space-y-md">
        <Card className="space-y-md">
          <div className="flex items-end gap-sm flex-wrap">
            <div className="min-w-0 flex-1 sm:max-w-xs">
              {/* The Select carries its own aria-label, so this is a
                  visible caption rather than a <label for>. */}
              <p className="text-label-md text-ink mb-1">Career path</p>
              <Select
                label="Career path"
                value={selectedPath}
                onChange={v => setSelectedPath(v as CareerPathKey)}
                options={Object.entries(CAREER_PATHS).map(([key, path]) => ({
                  value: key,
                  label: path.label,
                }))}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {ALL_FILTERS.map(f => (
              <FilterPill key={f} selected={typeFilter === f} onClick={() => setTypeFilter(f)}>
                {f}
              </FilterPill>
            ))}
          </div>
        </Card>

        <div className="flex items-baseline gap-sm flex-wrap">
          <h2 className="text-section-title text-ink">{pathInfo.label}</h2>
          <span className="text-body-sm text-muted-foreground">
            {pluralize(filtered.length, "resource")}
          </span>
        </div>

        {filtered.length > 0 ? (
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-md">
            {filtered.map(r => <ResourceCard key={r.id} r={r} onOpen={logEngagement} />)}
          </div>
        ) : (
          <Card>
            <EmptyState
              title="Nothing of that kind here"
              description={`This path has no ${typeFilter.toLowerCase()} resources listed. The other filters still have results.`}
            />
          </Card>
        )}
      </div>
    </StudentLayout>
  );
};

export default Learning;
