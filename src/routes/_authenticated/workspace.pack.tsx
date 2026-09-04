import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CalendarDays, Check, Loader2 } from "lucide-react";

import { WorkspaceShell } from "@/components/WorkspaceShell";
import {
  ReferenceUpload,
  composeInstructions,
  type ReferenceDoc,
} from "@/components/ReferenceUpload";
import { useStudyGeneration } from "@/lib/use-study-generation";
import { LEVELS, OUTPUT_META, type Level, type OutputKind } from "@/lib/study-schemas";

export const Route = createFileRoute("/_authenticated/workspace/pack")({
  head: () => ({
    meta: [
      { title: "Create Study Pack — StudyOS" },
      {
        name: "description",
        content:
          "Build a complete exam study pack — notes, flashcards, questions and mock papers — around your exam deadline.",
      },
      { property: "og:title", content: "Create Study Pack — StudyOS" },
      {
        property: "og:description",
        content: "One exam, all your topics, a full pack with mock papers and a deadline plan.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PackPage,
});

const LEVEL_LABELS: Record<Level, string> = {
  school: "School",
  undergraduate: "Undergraduate",
  university: "University",
  postgraduate: "Postgraduate",
  research: "Research-based (in-depth)",
};

const PACK_OUTPUTS: OutputKind[] = [
  "notes",
  "summary",
  "flashcards",
  "mcqs",
  "short_questions",
  "long_questions",
  "mock_paper",
];

function daysUntil(date: string) {
  const target = new Date(`${date}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

function PackPage() {
  const { run, isRunning, steps } = useStudyGeneration();

  const [exam, setExam] = useState("");
  const [topicsText, setTopicsText] = useState("");
  const [examDate, setExamDate] = useState("");
  const [instructions, setInstructions] = useState("");
  const [level, setLevel] = useState<Level>("university");
  const [selected, setSelected] = useState<OutputKind[]>(PACK_OUTPUTS);
  const [docs, setDocs] = useState<ReferenceDoc[]>([]);

  const topics = topicsText
    .split("\n")
    .map((t) => t.replace(/^[-*\d.)\s]+/, "").trim())
    .filter(Boolean)
    .slice(0, 20);

  const remaining = examDate ? daysUntil(examDate) : null;

  function submit() {
    void run({
      subject: exam.trim(),
      topics,
      outputs: selected,
      level,
      isPack: true,
      ...(examDate ? { examDate } : {}),
      ...(composeInstructions(instructions, docs)
        ? { instructions: composeInstructions(instructions, docs) }
        : {}),
    });
  }

  function toggle(kind: OutputKind) {
    setSelected((prev) =>
      prev.includes(kind) ? prev.filter((k) => k !== kind) : [...prev, kind],
    );
  }

  const canSubmit =
    exam.trim().length > 1 && topics.length > 0 && selected.length > 0 && !isRunning;


  return (
    <WorkspaceShell>
      <h1 className="text-4xl md:text-5xl">Create a study pack</h1>
      <p className="mt-3 text-muted-foreground">
        One exam, every topic, a full pack — notes, flashcards, questions and mock papers — planned
        around your deadline.
      </p>

      <div className="panel mt-8 p-6 md:p-8">
        <div className="grid gap-6 md:grid-cols-[1.6fr_1fr]">
          <div>
            <label htmlFor="exam" className="text-xs tracking-wide text-muted-foreground uppercase">
              Exam / subject
            </label>
            <input
              id="exam"
              value={exam}
              onChange={(e) => setExam(e.target.value)}
              placeholder="e.g. Internet of Things — End Semester"
              className="mt-1.5 w-full rounded-lg border border-input bg-background px-3.5 py-3 text-lg outline-none focus:border-ring"
            />
          </div>
          <div>
            <label
              htmlFor="exam-date"
              className="text-xs tracking-wide text-muted-foreground uppercase"
            >
              Exam date
            </label>
            <input
              id="exam-date"
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-input bg-background px-3.5 py-3 text-sm outline-none focus:border-ring"
            />
            {remaining !== null && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-primary">
                <CalendarDays className="size-3.5" />
                {remaining > 0
                  ? `${remaining} day${remaining === 1 ? "" : "s"} to prepare`
                  : remaining === 0
                    ? "Exam is today"
                    : "That date has passed"}
              </p>
            )}
          </div>
        </div>

        <div className="mt-6">
          <label htmlFor="topics" className="text-xs tracking-wide text-muted-foreground uppercase">
            Topics / units — one per line
          </label>
          <textarea
            id="topics"
            value={topicsText}
            onChange={(e) => setTopicsText(e.target.value)}
            rows={8}
            placeholder={"IoT Architecture\n3-layer architecture\nIoT Gateway\nMachine-to-Machine communication\nIoT Applications"}
            className="mt-1.5 w-full rounded-lg border border-input bg-background px-3.5 py-3 font-mono text-sm outline-none focus:border-ring"
          />
          <p className="mt-1.5 text-xs text-muted-foreground">
            {topics.length} topic{topics.length === 1 ? "" : "s"} detected (max 20)
          </p>
        </div>

        <div className="mt-8">
          <p className="text-xs tracking-wide text-muted-foreground uppercase">
            Included in the pack
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {PACK_OUTPUTS.map((kind) => {
              const active = selected.includes(kind);
              return (
                <button
                  type="button"
                  key={kind}
                  onClick={() => toggle(kind)}
                  className={
                    "rounded-xl border p-4 text-left transition-colors " +
                    (active
                      ? "border-primary bg-primary/10"
                      : "border-border bg-card hover:bg-secondary")
                  }
                >
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <span
                      className={
                        "flex size-4 items-center justify-center rounded-sm border text-[10px] " +
                        (active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border")
                      }
                    >
                      {active ? "✓" : ""}
                    </span>
                    {OUTPUT_META[kind].label}
                  </span>
                  <span className="mt-1.5 block text-xs text-muted-foreground">
                    {OUTPUT_META[kind].blurb}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <div>
            <p className="text-xs tracking-wide text-muted-foreground uppercase">Level</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {LEVELS.map((value) => (
                <button
                  type="button"
                  key={value}
                  onClick={() => setLevel(value)}
                  className={
                    "rounded-full border px-3.5 py-1.5 text-xs transition-colors " +
                    (level === value
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border text-muted-foreground hover:bg-secondary")
                  }
                >
                  {LEVEL_LABELS[value]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label
              htmlFor="instructions"
              className="text-xs tracking-wide text-muted-foreground uppercase"
            >
              Exam pattern / extra instructions (optional)
            </label>
            <textarea
              id="instructions"
              rows={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="70 marks, 3 hours, Section A/B/C pattern, focus on diagrams…"
              className="mt-1.5 w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm outline-none focus:border-ring"
            />
            <ReferenceUpload docs={docs} onChange={setDocs} disabled={isRunning} />
          </div>
        </div>

        <button
          onClick={submit}
          disabled={!canSubmit}
          className="mt-9 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 py-4 text-sm font-semibold text-primary-foreground shadow-lamp transition-transform hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-50"
        >
          {isRunning ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Building your study pack… section by section
            </>
          ) : (
            "Create study pack"
          )}
        </button>

        {steps.length > 0 && (
          <ul className="mt-6 space-y-2">
            {steps.map((step) => (
              <li key={step.kind} className="flex items-center gap-2.5 text-sm">
                <span className="flex size-4 items-center justify-center">
                  {step.status === "running" ? (
                    <Loader2 className="size-4 animate-spin text-primary" />
                  ) : step.status === "done" ? (
                    <Check className="size-4 text-primary" />
                  ) : step.status === "error" ? (
                    <span className="text-destructive">!</span>
                  ) : (
                    <span className="size-1.5 rounded-full bg-muted-foreground/50" />
                  )}
                </span>
                <span
                  className={
                    step.status === "pending" ? "text-muted-foreground" : "text-foreground"
                  }
                >
                  {OUTPUT_META[step.kind].label}
                  {step.status === "error" ? " — failed" : ""}
                </span>
              </li>
            ))}
          </ul>
        )}

      </div>
    </WorkspaceShell>
  );
}
