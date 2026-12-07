import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { StudentLayout } from "@/components/dashboard/StudentLayout";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { CAREER_PATHS, CareerPathKey, SALARY_DISCLAIMER } from "@/data/careerPaths";
import { CAREER_ROADMAPS } from "@/data/careerRoadmaps";
import { cn } from "@/lib/utils";
import { Tag, ProgressBar } from "@/components/ds/Primitives";
import { CheckCircle2, Circle, Lock, Zap, TrendingUp, Briefcase, Building2, ChevronRight, RotateCcw } from "lucide-react";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function normSkill(s: string): string {
  return s.toLowerCase().replace(/[\s.\-_()/]/g, "").replace(/js$/, "");
}

function isLearnedSkill(
  skill: string,
  profileNorms: Set<string>,
  checkedNorms: Set<string>
): boolean {
  // Handle "X or Y" patterns in roadmap data
  const parts = skill.split(" or ").map((p) => p.trim());
  return parts.some((part) => {
    const n = normSkill(part);
    for (const p of profileNorms) {
      if (p === n || p.includes(n) || n.includes(p)) return true;
    }
    for (const p of checkedNorms) {
      if (p === n || p.includes(n) || n.includes(p)) return true;
    }
    return false;
  });
}

// Six levels, named. They used to be six colours as well — gray, amber,
// blue, violet, emerald, cyan — none of which are in the palette, and
// none of which told the student anything the title did not.
function getLevelLabel(pct: number): { title: string; sub: string } {
  if (pct < 15) return { title: "Novice", sub: "Just getting started" };
  if (pct < 35) return { title: "Explorer", sub: "Building your base" };
  if (pct < 55) return { title: "Learner", sub: "Good momentum" };
  if (pct < 72) return { title: "Practitioner", sub: "Halfway there" };
  if (pct < 88) return { title: "Advanced", sub: "Almost there" };
  return { title: "Expert", sub: "Job-ready on this path" };
}

// Difficulty is an ordered scale, so it reads as one: a tonal climb from
// surface through the portal tint to ink. The old styles were dark-theme
// panels (`bg-emerald-950/60`) that render as near-black on white, in
// three colours that do not appear anywhere else in the product.
const DIFFICULTY_STYLES = {
  Beginner:     { bg: "bg-surface",       border: "border-hairline", badge: "bg-surface-subtle text-muted-foreground", icon: "🌱" },
  Intermediate: { bg: "bg-surface",       border: "border-hairline", badge: "bg-portal-tint text-ink",                 icon: "⚡" },
  Advanced:     { bg: "bg-surface",       border: "border-hairline", badge: "bg-ink text-surface",                     icon: "🔥" },
};

const JOB_LEVEL_STYLES = {
  Entry:  { label: "Entry level",  ring: "border-hairline" },
  Mid:    { label: "Mid level",    ring: "border-hairline" },
  Senior: { label: "Senior level", ring: "border-ink" },
};

// ─── SVG Readiness Ring ───────────────────────────────────────────────────────

function ReadinessRing({ pct, level }: { pct: number; level: ReturnType<typeof getLevelLabel> }) {
  const R = 56;
  const C = 2 * Math.PI * R;
  const dash = (pct / 100) * C;
  return (
    <div className="relative flex flex-col items-center">
      <svg width="152" height="152" viewBox="0 0 152 152">
        {/* Glow filter */}
        <defs>
          <filter id="glow">
            <feGaussianBlur stdDeviation="3" result="coloredBlur" />
            <feMerge><feMergeNode in="coloredBlur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        {/* The track was rgba(255,255,255,0.06) — invisible against a
            white page, so the ring had no context for its arc. */}
        <circle cx="76" cy="76" r={R} fill="none" stroke="#E6E6E6" strokeWidth="9" />
        {/* Progress arc, in the portal's accent. */}
        <circle
          cx="76" cy="76" r={R}
          fill="none"
          stroke="var(--portal-accent)"
          strokeWidth="9"
          strokeDasharray={`${dash} ${C}`}
          strokeLinecap="round"
          transform="rotate(-90 76 76)"
          style={{ transition: "stroke-dasharray 1.2s cubic-bezier(0.4,0,0.2,1)" }}
        />
        <text x="76" y="72" textAnchor="middle" fill="#000000" fontSize="26" fontWeight="600" fontFamily="JetBrains Mono, monospace">
          {pct}
        </text>
        <text x="76" y="88" textAnchor="middle" fill="#646464" fontSize="9" fontFamily="JetBrains Mono, monospace">
          % ready
        </text>
      </svg>
      <div className="mt-1 text-center">
        <p className="text-title-md text-ink">{level.title}</p>
        <p className="text-body-sm text-muted-foreground">{level.sub}</p>
      </div>
    </div>
  );
}

// ─── Phase Node Tracker ───────────────────────────────────────────────────────

function PhaseTracker({ phases, completions, activePhase }: {
  phases: { period: string; title: string }[];
  completions: number[];
  activePhase: number;
}) {
  return (
    <div className="flex items-center gap-0 relative">
      {phases.map((phase, i) => {
        const done = completions[i] >= 70;
        const active = i === activePhase;
        const locked = i > activePhase && !done;
        return (
          <div key={i} className="flex items-center">
            {/* Node */}
            <div className="flex flex-col items-center gap-1.5 relative">
              <div
                className={cn(
                  "w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all relative",
                  done && "border-ink bg-ink",
                  active && !done && "border-ink bg-portal-tint",
                  locked && "border-hairline bg-surface"
                )}
              >
                {done ? (
                  <CheckCircle2 aria-hidden="true" className="h-5 w-5 text-surface" />
                ) : locked ? (
                  <Lock aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <span className="font-mono text-mono-score tabular-nums text-ink">
                    {i + 1}
                  </span>
                )}
              </div>
              <div className="text-center">
                <p className={cn(
                  "text-label-md",
                  done && "text-ink",
                  active && !done && "text-ink",
                  locked && "text-muted-foreground"
                )}>
                  {done ? "Done" : active ? "You are here" : "Ahead"}
                </p>
                <p className="mt-0.5 max-w-[80px] text-center leading-tight text-body-sm text-muted-foreground hidden sm:block">
                  {phase.period}
                </p>
              </div>
            </div>

            {/* Connector */}
            {i < phases.length - 1 && (
              <div className="relative w-16 sm:w-24 h-0.5 mx-1 -mt-8">
                <div className="absolute inset-0 bg-surface-subtle" />
                {completions[i] >= 70 && <div className="absolute inset-0 bg-ink" />}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Phase Card ───────────────────────────────────────────────────────────────

function PhaseCard({
  phase, index, completion, isActive, isLocked, skills, onToggle,
}: {
  phase: { period: string; title: string; focus: string; skills: string[]; milestone: string };
  index: number;
  completion: number;
  isActive: boolean;
  isLocked: boolean;
  skills: Array<{ name: string; learned: boolean; fromProfile: boolean }>;
  onToggle: (skill: string) => void;
}) {
  // Emphasis by weight, not by glow. The old card carried two different
  // coloured box-shadows, both tuned for a dark background.
  return (
    <div
      className={cn(
        "relative overflow-hidden bg-surface rounded-card border p-lg transition-colors duration-state-change",
        isActive ? "border-ink" : "border-hairline",
      )}
    >
      {/* Phase accent rail */}
      <div className={cn(
        "absolute top-0 left-0 w-1 h-full",
        isLocked ? "bg-surface-subtle" : completion >= 70 ? "bg-ink" : "bg-portal",
      )} />

      <div className="pl-md">
        <div className="flex items-start justify-between gap-md mb-sm flex-wrap">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="font-mono text-mono-score tabular-nums text-muted-foreground">
                Phase {index + 1}
              </span>
              <span className="text-body-sm text-muted-foreground">·</span>
              <span className="text-body-sm text-muted-foreground">{phase.period}</span>
              {isActive && (
                <span className="px-2.5 py-0.5 rounded-full bg-ink text-label-md text-surface">
                  You are here
                </span>
              )}
            </div>
            <h3 className={cn("text-title-lg", isLocked ? "text-muted-foreground" : "text-ink")}>
              {phase.title}
            </h3>
            <p className="mt-0.5 text-body-sm text-muted-foreground">{phase.focus}</p>
          </div>

          <div className="shrink-0 text-right">
            <p className={cn(
              "font-mono text-mono-score tabular-nums",
              isLocked ? "text-muted-foreground" : "text-ink",
            )}>
              {Math.round(completion)}%
            </p>
            <ProgressBar
              className="w-16 mt-1"
              label={`Phase ${index + 1} is ${Math.round(completion)}% complete`}
              value={completion}
            />
          </div>
        </div>

        {/* Skills */}
        <div className="flex flex-wrap gap-2 mb-4">
          {skills.map(({ name, learned, fromProfile }) => (
            <button
              key={name}
              onClick={() => !fromProfile && onToggle(name)}
              title={fromProfile ? "From your profile" : learned ? "Click to unmark" : "Click to mark as learned"}
              aria-pressed={learned || fromProfile}
              className={cn(
                "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-label-md transition-colors duration-state-change",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]",
                fromProfile
                  ? "bg-ink text-surface cursor-default"
                  : learned
                  ? "bg-portal-tint text-ink cursor-pointer"
                  : isLocked
                  ? "border border-hairline text-muted-foreground cursor-not-allowed"
                  : "border border-hairline text-muted-foreground cursor-pointer hover:text-ink"
              )}
            >
              {(learned || fromProfile) && <CheckCircle2 aria-hidden="true" className="h-3 w-3 shrink-0" />}
              {!learned && !fromProfile && <Circle aria-hidden="true" className="h-3 w-3 shrink-0 opacity-40" />}
              {name}
              {fromProfile && <span className="opacity-70">· profile</span>}
            </button>
          ))}
        </div>

        {/* Milestone */}
        <div className={cn(
          "flex items-start gap-2 rounded-input px-3 py-2 text-body-sm",
          isLocked ? "bg-surface-subtle" : completion >= 70 ? "bg-ink text-surface" : "bg-portal-tint",
        )}>
          <span aria-hidden="true" className="shrink-0 mt-0.5">🎯</span>
          <p className={cn(isLocked && "text-muted-foreground", !isLocked && completion < 70 && "text-ink")}>
            <span className="text-label-md">Milestone: </span>
            {phase.milestone}
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── Project Card ─────────────────────────────────────────────────────────────

function ProjectCard({ project }: { project: {
  title: string; description: string; techStack: string[]; difficulty: "Beginner" | "Intermediate" | "Advanced"; outcome: string;
}}) {
  const s = DIFFICULTY_STYLES[project.difficulty];
  return (
    <div className={cn("border p-4 space-y-3 transition-all hover:brightness-110", s.bg, s.border)}>
      <div className="flex items-start justify-between gap-2">
        <h4 className="font-semibold text-ink text-sm leading-tight">{project.title}</h4>
        <span className={cn("shrink-0 text-[10px] font-semibold px-2 py-0.5 border flex items-center gap-1", s.badge)}>
          {s.icon} {project.difficulty}
        </span>
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed">{project.description}</p>
      <div className="flex flex-wrap gap-1.5">
        {project.techStack.map((t) => (
          <span key={t} className="text-[10px] px-2 py-0.5 bg-canvas border border-hairline text-muted-foreground font-mono">
            {t}
          </span>
        ))}
      </div>
      <div className="pt-2 border-t border-white/5 flex items-center gap-2">
        <TrendingUp className="h-3.5 w-3.5 text-portal-text shrink-0" />
        <p className="text-[11px] text-muted-foreground italic">{project.outcome}</p>
      </div>
    </div>
  );
}

// ─── Job Level Card ───────────────────────────────────────────────────────────

function JobLevelCard({ level }: { level: { level: "Entry" | "Mid" | "Senior"; titles: string[]; salary: string; experience: string; keySkills: string[] } }) {
  const s = JOB_LEVEL_STYLES[level.level];
  return (
    <div className={cn("bg-surface rounded-card border p-lg flex-1 min-w-0 space-y-sm", s.ring)}>
      <div>
        <span className="text-label-md text-muted-foreground">{s.label}</span>
        <p className="mt-1 text-title-lg text-ink leading-tight">
          {level.titles[0]}
        </p>
        {level.titles[1] && (
          <p className="mt-0.5 text-body-sm text-muted-foreground">
            also: {level.titles.slice(1).join(", ")}
          </p>
        )}
      </div>

      <div className="flex items-start justify-between gap-sm">
        <div>
          <p className="text-label-md text-muted-foreground">Typical pay</p>
          <p className="font-mono text-mono-score text-ink">{level.salary}</p>
        </div>
        <div className="text-right">
          <p className="text-label-md text-muted-foreground">Experience</p>
          <p className="text-body-md text-ink">{level.experience}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 pt-sm border-t border-hairline">
        {level.keySkills.map((sk) => <Tag key={sk}>{sk}</Tag>)}
      </div>
    </div>
  );
}

// ─── No Career Goal State ─────────────────────────────────────────────────────

function NoCareerGoal() {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
      <div className="text-6xl mb-6">🗺️</div>
      <h2 className="font-semibold text-2xl text-ink mb-3">
        Your roadmap is waiting
      </h2>
      <p className="text-muted-foreground max-w-sm text-sm leading-relaxed mb-6">
        Set your career goal first and we'll generate a personalized 6-month roadmap — with phases, projects, and salary targets.
      </p>
      <button
        onClick={() => navigate("/onboarding/jobseeker")}
        className="flex items-center gap-2 px-6 py-3 bg-ink text-white font-semibold text-sm hover:brightness-110 transition-all"
      >
        Take the Career Quiz <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function CareerRoadmap() {
  const { profile } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const pathKey = profile?.career_goal as CareerPathKey | null | undefined;
  const roadmap = pathKey ? CAREER_ROADMAPS[pathKey] : null;
  const careerPath = pathKey ? CAREER_PATHS[pathKey] : null;

  // ─ Skill sets ─
  const profileSkillNorms = useMemo<Set<string>>(() => {
    const skills: string[] = (profile as any)?.skills ?? [];
    return new Set(skills.map(normSkill));
  }, [profile]);

  // ─ Manually checked skills ─
  // Persisted per user and path. This used to live in localStorage, so a
  // learner's roadmap progress disappeared whenever they opened the site
  // on another device.
  const [checked, setChecked] = useState<Set<string>>(new Set());

  const checkedNorms = useMemo(
    () => new Set([...checked].map(normSkill)),
    [checked]
  );

  useEffect(() => {
    if (!profile?.id || !pathKey) { setChecked(new Set()); return; }
    let cancelled = false;

    (async () => {
      const { data, error } = await (supabase as any)
        .from("roadmap_progress")
        .select("skill")
        .eq("user_id", profile.id)
        .eq("career_path", pathKey);

      if (cancelled) return;
      if (error) {
        console.error("Couldn't load roadmap progress:", error);
        return;
      }
      setChecked(new Set((data ?? []).map((r: any) => r.skill)));
    })();

    return () => { cancelled = true; };
  }, [profile?.id, pathKey]);

  async function toggleSkill(skill: string) {
    if (!profile?.id || !pathKey) return;

    const wasChecked = checked.has(skill);
    const next = new Set(checked);
    wasChecked ? next.delete(skill) : next.add(skill);
    setChecked(next); // optimistic: ticking a skill should feel instant

    const { error } = wasChecked
      ? await (supabase as any)
          .from("roadmap_progress")
          .delete()
          .eq("user_id", profile.id)
          .eq("career_path", pathKey)
          .eq("skill", skill)
      : await (supabase as any)
          .from("roadmap_progress")
          .upsert({
            user_id: profile.id,
            career_path: pathKey,
            skill,
            checked_at: new Date().toISOString(),
          }, { onConflict: "user_id,career_path,skill" });

    if (error) {
      console.error("Couldn't save roadmap progress:", error);
      setChecked(checked); // roll back rather than show progress that didn't save
      toast({ title: "Progress not saved", description: error.message, variant: "destructive" });
    }
  }

  async function resetProgress() {
    if (!profile?.id || !pathKey) return;
    const previous = checked;
    setChecked(new Set());

    const { error } = await (supabase as any)
      .from("roadmap_progress")
      .delete()
      .eq("user_id", profile.id)
      .eq("career_path", pathKey);

    if (error) {
      console.error("Couldn't reset roadmap progress:", error);
      setChecked(previous);
      toast({ title: "Reset failed", description: error.message, variant: "destructive" });
    }
  }

  // ─ Computed data ─
  const phaseData = useMemo(() => {
    if (!roadmap) return [];
    return roadmap.phases.map((phase) => ({
      ...phase,
      skills: phase.skills.map((name) => {
        const fromProfile = isLearnedSkill(name, profileSkillNorms, new Set());
        const learned = fromProfile || isLearnedSkill(name, new Set(), checkedNorms);
        return { name, learned, fromProfile };
      }),
    }));
  }, [roadmap, profileSkillNorms, checkedNorms]);

  const phaseCompletions = useMemo(
    () => phaseData.map((p) => p.skills.length === 0 ? 0 : (p.skills.filter((s) => s.learned).length / p.skills.length) * 100),
    [phaseData]
  );

  const activePhase = useMemo(() => {
    const first = phaseCompletions.findIndex((c) => c < 70);
    return first === -1 ? phaseCompletions.length - 1 : first;
  }, [phaseCompletions]);

  const allSkills = useMemo(() => {
    if (!roadmap) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    roadmap.phases.forEach((p) => p.skills.forEach((s) => { if (!seen.has(s)) { seen.add(s); out.push(s); } }));
    return out;
  }, [roadmap]);

  const readinessPct = useMemo(() => {
    if (allSkills.length === 0) return 0;
    const learned = allSkills.filter((s) => isLearnedSkill(s, profileSkillNorms, checkedNorms)).length;
    return Math.round((learned / allSkills.length) * 100);
  }, [allSkills, profileSkillNorms, checkedNorms]);

  const level = getLevelLabel(readinessPct);
  const checkedCount = [...checked].length;

  return (
    <StudentLayout>
        <div className="max-w-5xl mx-auto pb-16">

          {!pathKey || !roadmap || !careerPath ? (
            <NoCareerGoal />
          ) : (
            <>
              {/* ── HERO BANNER ─────────────────────────────────────────── */}
              <div
                className="relative overflow-hidden border-b border-hairline"
                style={{
                  background: "linear-gradient(135deg, var(--portal-tint) 0%, rgba(255,255,255,0) 60%), #FFFFFF",
                }}
              >
                {/* Background grid pattern */}
                <div
                  className="absolute inset-0 opacity-[0.03]"
                  style={{
                    backgroundImage: "linear-gradient(#E6E6E6 1px, transparent 1px), linear-gradient(90deg, #E6E6E6 1px, transparent 1px)",
                    backgroundSize: "32px 32px",
                  }}
                />
                {/* Glow orb */}
                <div
                  className="absolute -top-20 -right-20 w-64 h-64 rounded-full opacity-10 blur-3xl"
                  style={{ background: "radial-gradient(circle, var(--portal-accent), transparent 70%)" }}
                />

                <div className="relative p-6 pb-0">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 mb-6">
                    {/* Career Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xs font-semibold text-muted-foreground font-mono">
                          Career Roadmap
                        </span>
                        <span className="text-muted-foreground">·</span>
                        <span className="text-xs font-semibold" style={{ color: careerPath.demandLevel === "Explosive" ? "#10B981" : "#0E7490" }}>
                          {careerPath.demandLevel} Demand
                        </span>
                      </div>
                      <h1 className="font-semibold text-3xl sm:text-4xl text-ink tracking-tight flex items-center gap-3 mb-3">
                        <span className="text-4xl">{careerPath.emoji}</span>
                        {careerPath.label}
                      </h1>
                      <p className="text-muted-foreground text-sm leading-relaxed max-w-md">{roadmap.summary}</p>

                      <div className="flex flex-wrap items-center gap-3 mt-4">
                        <span className="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 bg-surface-subtle border border-hairline text-portal-text">
                          <Briefcase className="h-3 w-3" /> {careerPath.salaryRange}
                        </span>
                        <span className="text-[10px] text-muted-foreground basis-full">{SALARY_DISCLAIMER}</span>
                        <span className="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 bg-surface border border-hairline text-muted-foreground">
                          ⏱ 6-month roadmap
                        </span>
                        <span className="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 bg-surface border border-hairline text-muted-foreground">
                          🎯 {allSkills.length} skills tracked
                        </span>
                        {checkedCount > 0 && (
                          <button
                            onClick={resetProgress}
                            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-attention transition-colors"
                            title="Reset manual progress"
                          >
                            <RotateCcw className="h-3 w-3" /> Reset progress
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Readiness Ring */}
                    <ReadinessRing pct={readinessPct} level={level} />
                  </div>

                  {/* Phase node tracker */}
                  <div className="flex items-end pb-6">
                    <PhaseTracker
                      phases={roadmap.phases}
                      completions={phaseCompletions}
                      activePhase={activePhase}
                    />
                  </div>
                </div>
              </div>

              <div className="p-6 space-y-10">

                {/* ── PHASE TIMELINE ───────────────────────────────────────── */}
                <section>
                  <div className="flex items-center gap-3 mb-5">
                    <h2 className="text-section-title text-ink">
                      Skill roadmap
                    </h2>
                    <div className="flex-1 h-px bg-hairline" />
                    <span className="shrink-0 font-mono text-mono-score tabular-nums text-muted-foreground">
                      {phaseData.reduce((a, p) => a + p.skills.filter((s) => s.learned).length, 0)} / {allSkills.length} skills
                    </span>
                  </div>

                  {/* Skill legend */}
                  <div className="flex flex-wrap items-center gap-4 mb-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <span aria-hidden="true" className="w-3 h-3 rounded-full bg-ink inline-block" />
                      From your profile
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span aria-hidden="true" className="w-3 h-3 rounded-full bg-portal-tint inline-block" />
                      You marked it
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span aria-hidden="true" className="w-3 h-3 rounded-full border border-hairline inline-block" />
                      Still to learn
                    </span>
                  </div>

                  <div className="space-y-4">
                    {phaseData.map((phase, i) => (
                      <PhaseCard
                        key={i}
                        phase={phase}
                        index={i}
                        completion={phaseCompletions[i]}
                        isActive={i === activePhase}
                        isLocked={i > activePhase && phaseCompletions[i] === 0}
                        skills={phase.skills}
                        onToggle={toggleSkill}
                      />
                    ))}
                  </div>
                </section>

                {/* ── PROJECT IDEAS ─────────────────────────────────────────── */}
                <section>
                  <div className="flex items-center gap-3 mb-5">
                    <h2 className="font-semibold text-lg text-ink">
                      Portfolio Projects
                    </h2>
                    <div className="flex-1 h-px bg-surface-subtle" />
                    <span className="text-xs text-muted-foreground">{roadmap.projects.length} project ideas</span>
                  </div>
                  <p className="text-xs text-muted-foreground mb-4">
                    Build these to prove your skills to employers. Start with Beginner — ship at least 2 before applying.
                  </p>
                  <div className="grid sm:grid-cols-2 gap-4">
                    {roadmap.projects.map((proj) => (
                      <ProjectCard key={proj.title} project={proj} />
                    ))}
                  </div>
                </section>

                {/* ── JOB PROGRESSION ──────────────────────────────────────── */}
                <section>
                  <div className="flex items-center gap-3 mb-5">
                    <h2 className="font-semibold text-lg text-ink">
                      Job Progression
                    </h2>
                    <div className="flex-1 h-px bg-surface-subtle" />
                  </div>
                  <p className="text-xs text-muted-foreground mb-4">
                    Where this path takes you — title, experience, and salary ranges in India.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-4">
                    {roadmap.jobLevels.map((lvl, i) => (
                      <div key={lvl.level} className="flex items-stretch gap-4 flex-1 min-w-0">
                        <JobLevelCard level={lvl} />
                        {i < roadmap.jobLevels.length - 1 && (
                          <div className="hidden sm:flex items-center text-muted-foreground">
                            <ChevronRight className="h-5 w-5" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                {/* ── TOP COMPANIES ─────────────────────────────────────────── */}
                <section>
                  <div className="flex items-center gap-3 mb-5">
                    <h2 className="font-semibold text-lg text-ink">
                      Top Companies Hiring
                    </h2>
                    <div className="flex-1 h-px bg-surface-subtle" />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {roadmap.topCompanies.map((company) => (
                      <span
                        key={company}
                        className="flex items-center gap-2 px-3 py-1.5 bg-surface border border-hairline text-xs font-semibold text-ink hover:border-hairline transition-colors"
                      >
                        <Building2 className="h-3 w-3 text-muted-foreground" />
                        {company}
                      </span>
                    ))}
                  </div>
                </section>

                {/* ── CTA ───────────────────────────────────────────────────── */}
                <div
                  className="border border-hairline p-6 flex flex-col sm:flex-row items-center justify-between gap-4"
                  style={{ background: "linear-gradient(135deg, rgba(14,116,144,0.08), transparent)" }}
                >
                  <div>
                    <p className="font-semibold text-ink">
                      {readinessPct >= 60
                        ? "You're ready to start applying!"
                        : "Keep building your skills — then apply"}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {readinessPct >= 60
                        ? `At ${readinessPct}% readiness, you match the profile for entry-level roles. Start applying now.`
                        : `At ${readinessPct}% readiness, focus on Phase ${activePhase + 1} first. Jobs are waiting when you're ready.`}
                    </p>
                  </div>
                  <div className="flex gap-3 shrink-0">
                    <button
                      onClick={() => navigate("/ats-check")}
                      className="px-4 py-2 border border-ink text-portal-text text-xs font-semibold hover:bg-portal-tint transition-all"
                    >
                      Check ATS Match
                    </button>
                    <button
                      onClick={() => navigate("/careers")}
                      className="flex items-center gap-2 px-4 py-2 bg-ink text-white text-xs font-semibold hover:brightness-110 transition-all"
                    >
                      Browse Jobs <Zap className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
  </StudentLayout>
  );
}
