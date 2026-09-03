import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { WorkspaceShell } from "@/components/WorkspaceShell";
import { getStudySet } from "@/lib/study.functions";
import { getStudyProgress, saveStudyProgress } from "@/lib/progress.functions";
import { buildStudyPackPdf } from "@/lib/study-pdf";
import {
  OUTPUT_META,
  type FlashcardsContent,
  type MarkdownContent,
  type McqsContent,
  type OutputKind,
  type QuestionsContent,
} from "@/lib/study-schemas";

export const Route = createFileRoute("/_authenticated/workspace/set/$setId")({
  head: () => ({
    meta: [
      { title: "Study set — StudyOS" },
      { name: "description", content: "Your generated notes, flashcards, MCQs and questions." },
      { property: "og:title", content: "Study set — StudyOS" },
      { property: "og:description", content: "Generated study material for your topics." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SetPage,
});

function MarkdownView({ content }: { content: MarkdownContent }) {
  return (
    <div className="prose-study">
      <Markdown remarkPlugins={[remarkGfm]}>{content.markdown}</Markdown>
    </div>
  );
}

function Flashcards({
  content,
  flipped,
  onFlip,
}: {
  content: FlashcardsContent;
  flipped: Record<number, boolean>;
  onFlip: (index: number) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {content.cards.map((card, i) => (
        <button
          key={i}
          onClick={() => onFlip(i)}
          className="min-h-36 rounded-xl border border-border bg-card p-5 text-left transition-colors hover:border-primary/60"
        >
          <span className="text-[11px] tracking-wide text-primary uppercase">{card.topic}</span>
          <p className="mt-2 text-sm font-semibold">{card.front}</p>
          <p className="mt-3 text-sm text-muted-foreground">
            {flipped[i] ? card.back : "Tap to reveal"}
          </p>
        </button>
      ))}
    </div>
  );
}

function Mcqs({
  content,
  picked,
  onPick,
}: {
  content: McqsContent;
  picked: Record<number, number>;
  onPick: (index: number, option: number) => void;
}) {
  return (
    <ol className="space-y-5">
      {content.items.map((item, i) => (
        <li key={i} className="rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold">
            {i + 1}. {item.question}
          </p>
          <div className="mt-3 grid gap-2">
            {item.options.map((option, oi) => {
              const chosen = picked[i];
              const isAnswer = oi === item.answerIndex;
              const show = chosen !== undefined;
              return (
                <button
                  key={oi}
                  onClick={() => onPick(i, oi)}
                  className={
                    "rounded-lg border px-3.5 py-2 text-left text-sm transition-colors " +
                    (show && isAnswer
                      ? "border-primary bg-primary/12 text-primary"
                      : show && chosen === oi
                        ? "border-destructive/70 text-destructive"
                        : "border-border hover:bg-secondary")
                  }
                >
                  {String.fromCharCode(65 + oi)}. {option}
                </button>
              );
            })}
          </div>
          {picked[i] !== undefined && (
            <p className="mt-3 text-xs text-muted-foreground">{item.explanation}</p>
          )}
        </li>
      ))}
    </ol>
  );
}

function QuestionList({ content }: { content: QuestionsContent }) {
  return (
    <ol className="space-y-4">
      {content.items.map((item, i) => (
        <li key={i} className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-start justify-between gap-4">
            <p className="text-sm font-semibold">
              {i + 1}. {item.question}
            </p>
            <span className="shrink-0 rounded-full border border-border px-2.5 py-0.5 text-[11px] text-muted-foreground">
              {item.marks} marks
            </span>
          </div>
          <div className="prose-study mt-3 text-sm">
            <Markdown remarkPlugins={[remarkGfm]}>{item.answer}</Markdown>
          </div>
        </li>
      ))}
    </ol>
  );
}

type ProgressHandlers = {
  flipped: Record<number, boolean>;
  onFlip: (index: number) => void;
  picked: Record<number, number>;
  onPick: (index: number, option: number) => void;
};

function renderOutput(kind: OutputKind, content: unknown, handlers: ProgressHandlers) {
  switch (kind) {
    case "notes":
    case "summary":
    case "mock_paper":
      return <MarkdownView content={content as MarkdownContent} />;
    case "flashcards":
      return (
        <Flashcards
          content={content as FlashcardsContent}
          flipped={handlers.flipped}
          onFlip={handlers.onFlip}
        />
      );
    case "mcqs":
      return (
        <Mcqs content={content as McqsContent} picked={handlers.picked} onPick={handlers.onPick} />
      );
    default:
      return <QuestionList content={content as QuestionsContent} />;
  }
}

function SetPage() {
  const { setId } = Route.useParams();
  const fetchSet = useServerFn(getStudySet);
  const { data, isPending } = useQuery({
    queryKey: ["study-set", setId],
    queryFn: () => fetchSet({ data: { setId } }),
  });

  const outputs = useMemo(() => data?.outputs ?? [], [data]);
  const [active, setActive] = useState<OutputKind | null>(null);
  const [exporting, setExporting] = useState(false);
  const current = active ?? (outputs[0]?.kind as OutputKind | undefined) ?? null;

  // ---- Saved progress: restore on open, persist as the student works ----
  const fetchProgress = useServerFn(getStudyProgress);
  const persist = useServerFn(saveStudyProgress);
  const [flipped, setFlipped] = useState<Record<number, boolean>>({});
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [restored, setRestored] = useState(false);

  const { data: progress } = useQuery({
    queryKey: ["study-progress", setId],
    queryFn: () => fetchProgress({ data: { setId } }),
  });

  useEffect(() => {
    if (restored || progress === undefined) return;
    if (progress) {
      const flippedMap: Record<number, boolean> = {};
      for (const index of progress.flipped ?? []) flippedMap[index] = true;
      setFlipped(flippedMap);
      const answers: Record<number, number> = {};
      for (const [key, value] of Object.entries(progress.answers ?? {})) {
        answers[Number(key)] = value;
      }
      setPicked(answers);
      if (progress.last_kind) setActive(progress.last_kind as OutputKind);
    }
    setRestored(true);
  }, [progress, restored]);

  const saveRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (!restored || !current) return;
    clearTimeout(saveRef.current);
    saveRef.current = setTimeout(() => {
      void persist({
        data: {
          setId,
          lastKind: current,
          flipped: Object.entries(flipped)
            .filter(([, value]) => value)
            .map(([key]) => Number(key)),
          answers: Object.fromEntries(
            Object.entries(picked).map(([key, value]) => [String(key), value]),
          ),
        },
      }).catch(() => {
        /* progress saving is best-effort */
      });
    }, 700);
    return () => clearTimeout(saveRef.current);
  }, [restored, current, flipped, picked, persist, setId]);

  if (isPending) {
    return (
      <WorkspaceShell>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading study set…
        </div>
      </WorkspaceShell>
    );
  }

  if (!data) {
    return (
      <WorkspaceShell>
        <h1 className="text-3xl">Study set not found</h1>
        <Link to="/workspace/library" className="mt-4 inline-block text-sm text-primary">
          Back to library
        </Link>
      </WorkspaceShell>
    );
  }

  const activeOutput = outputs.find((o) => o.kind === current);

  async function downloadPdf() {
    if (!data || !outputs.length) return;
    setExporting(true);
    try {
      buildStudyPackPdf(data.set, outputs);
      toast.success("PDF downloaded");
    } catch {
      toast.error("Could not build the PDF");
    } finally {
      setExporting(false);
    }
  }

  return (
    <WorkspaceShell>
      <Link
        to="/workspace/library"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Library
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-4xl md:text-5xl">{data.set.subject}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{data.set.topics.join(" · ")}</p>
          {(data.set.is_pack || data.set.exam_date) && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              {data.set.is_pack && (
                <span className="rounded-full border border-primary/50 px-2.5 py-0.5 text-primary">
                  Study pack
                </span>
              )}
              {data.set.exam_date && (
                <span className="rounded-full border border-border px-2.5 py-0.5 text-muted-foreground">
                  Exam {new Date(`${data.set.exam_date}T00:00:00`).toLocaleDateString()}
                </span>
              )}
            </div>
          )}
        </div>

        <button
          onClick={downloadPdf}
          disabled={exporting || !outputs.length}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {exporting ? (
            <Loader2 className="size-4 animate-spin" strokeWidth={1.75} />
          ) : (
            <Download className="size-4" strokeWidth={1.75} />
          )}
          Export PDF
        </button>
      </div>


      <div className="mt-7 flex flex-wrap gap-2 border-b border-border pb-3">
        {outputs.map((output) => {
          const kind = output.kind as OutputKind;
          const isActive = kind === current;
          return (
            <button
              key={output.id}
              onClick={() => setActive(kind)}
              className={
                "rounded-lg px-3.5 py-2 text-sm transition-colors " +
                (isActive
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:bg-secondary")
              }
            >
              {OUTPUT_META[kind]?.label ?? kind}
            </button>
          );
        })}
      </div>

      <div className="mt-7">
        {activeOutput ? (
          renderOutput(activeOutput.kind as OutputKind, activeOutput.content, {
            flipped,
            onFlip: (index) => setFlipped((prev) => ({ ...prev, [index]: !prev[index] })),
            picked,
            onPick: (index, option) => setPicked((prev) => ({ ...prev, [index]: option })),
          })
        ) : (
          <p className="text-sm text-muted-foreground">This set has no saved material.</p>
        )}
      </div>
    </WorkspaceShell>
  );
}
