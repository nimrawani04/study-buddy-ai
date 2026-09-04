import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Check, Loader2 } from "lucide-react";

import { WorkspaceShell } from "@/components/WorkspaceShell";
import {
  ReferenceUpload,
  composeInstructions,
  type ReferenceDoc,
} from "@/components/ReferenceUpload";
import { useStudyGeneration } from "@/lib/use-study-generation";
import { LEVELS, OUTPUT_KINDS, OUTPUT_META, type Level, type OutputKind } from "@/lib/study-schemas";

export const Route = createFileRoute("/_authenticated/workspace/")({
  head: () => ({
    meta: [
      { title: "Generate study material — StudyOS" },
      {
        name: "description",
        content: "Enter your subject and topics and generate notes, flashcards, MCQs and questions.",
      },
      { property: "og:title", content: "Generate study material — StudyOS" },
      {
        property: "og:description",
        content: "Build a study set from your syllabus topics in one run.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: GeneratePage,
});

const LEVEL_LABELS: Record<Level, string> = {
  school: "School",
  undergraduate: "Undergraduate",
  university: "University",
  postgraduate: "Postgraduate",
  research: "Research-based (in-depth)",
};

function GeneratePage() {
  const { run, isRunning, steps } = useStudyGeneration();

  const [subject, setSubject] = useState("");
  const [topicsText, setTopicsText] = useState("");
  const [instructions, setInstructions] = useState("");
  const [level, setLevel] = useState<Level>("university");
  const [selected, setSelected] = useState<OutputKind[]>(["notes", "flashcards", "mcqs"]);
  const [docs, setDocs] = useState<ReferenceDoc[]>([]);

  const topics = topicsText
    .split("\n")
    .map((t) => t.replace(/^[-*\d.)\s]+/, "").trim())
    .filter(Boolean)
    .slice(0, 20);

  function submit() {
    const composed = composeInstructions(instructions, docs);
    void run({
      subject: subject.trim(),
      topics,
      outputs: selected,
      level,
      ...(composed ? { instructions: composed } : {}),
    });
  }

  function toggle(kind: OutputKind) {
    setSelected((prev) =>
      prev.includes(kind) ? prev.filter((k) => k !== kind) : [...prev, kind],
    );
  }

  const canSubmit =
    subject.trim().length > 1 && topics.length > 0 && selected.length > 0 && !isRunning;


  return (
    <WorkspaceShell>
      <h1 className="text-4xl md:text-5xl">What do you want to study?</h1>
      <p className="mt-3 text-muted-foreground">
        Paste your topic list from the syllabus, choose the outputs, and StudyOS builds the whole
        set in one run.
      </p>

      <Link
        to="/workspace/pack"
        className="mt-6 flex items-center justify-between gap-4 rounded-xl border border-primary/40 bg-primary/5 px-5 py-4 transition-colors hover:bg-primary/10"
      >
        <span>
          <span className="block text-sm font-semibold">Preparing for an exam?</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            Create a full study pack with mock papers and a deadline.
          </span>
        </span>
        <span className="text-sm text-primary">Create study pack →</span>
      </Link>

      <div className="panel mt-8 p-6 md:p-8">
        <label htmlFor="subject" className="text-xs tracking-wide text-muted-foreground uppercase">
          Subject
        </label>
        <input
          id="subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="e.g. Internet of Things"
          className="mt-1.5 w-full rounded-lg border border-input bg-background px-3.5 py-3 text-lg outline-none focus:border-ring"
        />

        <div className="mt-6">
          <label htmlFor="topics" className="text-xs tracking-wide text-muted-foreground uppercase">
            Topics — one per line
          </label>
          <textarea
            id="topics"
            value={topicsText}
            onChange={(e) => setTopicsText(e.target.value)}
            rows={7}
            placeholder={"IoT Architecture\n3-layer architecture\n5-layer architecture\nIoT Gateway\nMachine-to-Machine communication"}
            className="mt-1.5 w-full rounded-lg border border-input bg-background px-3.5 py-3 font-mono text-sm outline-none focus:border-ring"
          />
          <p className="mt-1.5 text-xs text-muted-foreground">
            {topics.length} topic{topics.length === 1 ? "" : "s"} detected (max 20)
          </p>
        </div>

        <div className="mt-8">
          <p className="text-xs tracking-wide text-muted-foreground uppercase">What do you want?</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {OUTPUT_KINDS.map((kind) => {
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
              Extra instructions (optional)
            </label>
            <textarea
              id="instructions"
              rows={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Follow our university pattern, focus on diagrams, keep answers exam-length…"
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
              Building your study set…
            </>
          ) : (
            "Generate study set"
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
