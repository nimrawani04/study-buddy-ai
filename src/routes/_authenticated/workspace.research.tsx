import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import {
  Check,
  Download,
  ExternalLink,
  Loader2,
  Quote,
  Search,
  Share2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

import { WorkspaceShell } from "@/components/WorkspaceShell";
import { PaperDetailsPanel } from "@/components/PaperDetailsPanel";
import { buildReadingPathPdf } from "@/lib/research-pdf";
import { researchTopic, shareReadingPath } from "@/lib/research.functions";
import type { ReadingStep, ResearchPaper } from "@/lib/research-types";

export const Route = createFileRoute("/_authenticated/workspace/research")({
  head: () => ({
    meta: [
      { title: "Research papers & reading order — StudyOS" },
      {
        name: "description",
        content:
          "Type any topic and get relevant academic papers plus a suggested order to read them in.",
      },
      { property: "og:title", content: "Research papers & reading order — StudyOS" },
      {
        property: "og:description",
        content: "Find real papers for your topic and a staged reading path through them.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResearchPage,
});

type Result = {
  topic: string;
  overview: string;
  papers: ResearchPaper[];
  order: ReadingStep[];
  searchTips: string[];
  planError: string;
};

const STAGES = [
  { key: "foundation", label: "Start here — foundations", hint: "Background, surveys, definitions" },
  { key: "core", label: "Core reading", hint: "The essential works on this topic" },
  { key: "advanced", label: "Go deeper", hint: "Recent, specialised or advanced work" },
] as const;

const EXAMPLES = [
  "Machine-to-machine communication in IoT",
  "Federated learning privacy",
  "Graph neural networks for drug discovery",
];

function ResearchPage() {
  const search = useServerFn(researchTopic);
  const createShare = useServerFn(shareReadingPath);
  const [topic, setTopic] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [selected, setSelected] = useState<ResearchPaper | null>(null);
  const [sharing, setSharing] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const searchInFlight = useRef(false);

  async function run(value: string) {
    const query = value.trim();
    if (query.length < 2 || searchInFlight.current) return;
    searchInFlight.current = true;
    setLoading(true);
    setResult(null);
    setShareUrl("");
    setSelected(null);
    try {
      const data = (await search({ data: { topic: query } })) as Result;
      if (!data.papers.length) toast.error("No papers found — try different wording.");
      setResult(data);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Research failed. Try again.");
    } finally {
      searchInFlight.current = false;
      setLoading(false);
    }
  }

  function exportPdf() {
    if (!result) return;
    buildReadingPathPdf({
      topic: result.topic,
      overview: result.overview,
      papers: result.papers,
      order: result.order,
      searchTips: result.searchTips,
      shareUrl: shareUrl || undefined,
    });
  }

  async function share() {
    if (!result || sharing) return;
    if (shareUrl) {
      await navigator.clipboard.writeText(shareUrl).catch(() => {});
      toast.success("Share link copied again");
      return;
    }
    setSharing(true);
    try {
      const res = (await createShare({
        data: {
          topic: result.topic,
          overview: result.overview,
          papers: result.papers as unknown as Record<string, unknown>[],
          order: result.order as unknown as Record<string, unknown>[],
          searchTips: result.searchTips,
        },
      })) as { shareId: string };
      const url = `${window.location.origin}/share/${res.shareId}`;
      setShareUrl(url);
      await navigator.clipboard.writeText(url).catch(() => {});
      toast.success("Share link copied to your clipboard");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create a share link");
    } finally {
      setSharing(false);
    }
  }

  const byId = new Map((result?.papers ?? []).map((p) => [p.id, p]));
  const ordered = new Set((result?.order ?? []).map((s) => s.id));
  const extras = (result?.papers ?? []).filter((p) => !ordered.has(p.id));

  return (
    <WorkspaceShell>
      <h1 className="text-4xl md:text-5xl">Research a topic</h1>
      <p className="mt-3 text-muted-foreground">
        Type any topic. StudyOS pulls real academic papers from the open literature and lays out the
        order to read them in — foundations first, then the core works, then the frontier.
      </p>

      <div className="panel mt-8 p-5 md:p-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(topic);
          }}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. IoT gateway architectures"
            aria-label="Research topic"
            className="w-full rounded-lg border border-input bg-background px-3.5 py-3 text-lg outline-none focus:border-ring"
          />
          <button
            type="submit"
            disabled={loading || topic.trim().length < 2}
            className="flex items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-transform hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-50"
          >
            {loading ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
            {loading ? "Searching…" : "Find papers"}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap gap-2">
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                setTopic(example);
                void run(example);
              }}
              className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground transition-colors hover:bg-secondary"
            >
              {example}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <p className="mt-8 text-sm text-muted-foreground">
          Searching the literature and building your reading order…
        </p>
      )}

      {result && result.papers.length > 0 && (
        <div className="mt-10 space-y-10">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <p className="text-sm text-muted-foreground">
              {result.papers.length} papers for <span className="text-foreground">{result.topic}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={exportPdf}
                className="flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm transition-colors hover:bg-secondary"
              >
                <Download className="size-4" /> Export PDF
              </button>
              <button
                onClick={() => void share()}
                disabled={sharing}
                className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-transform hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-60"
              >
                {sharing ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : shareUrl ? (
                  <Check className="size-4" />
                ) : (
                  <Share2 className="size-4" />
                )}
                {shareUrl ? "Link copied" : "Share link"}
              </button>
            </div>
          </div>
          {shareUrl && (
            <p className="-mt-6 text-xs break-all text-muted-foreground">{shareUrl}</p>
          )}
          {result.planError && (
            <p className="rounded-lg border border-border bg-secondary px-4 py-3 text-sm text-muted-foreground">
              {result.planError}
            </p>
          )}
          {result.overview && (
            <section className="panel p-6">
              <h2 className="text-xs tracking-wide text-muted-foreground uppercase">
                Research landscape
              </h2>
              <p className="mt-2 leading-relaxed">{result.overview}</p>
            </section>
          )}

          {STAGES.map((stage) => {
            const steps = result.order.filter((s) => s.stage === stage.key);
            if (!steps.length) return null;
            return (
              <section key={stage.key}>
                <h2 className="text-2xl">{stage.label}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{stage.hint}</p>
                <ol className="mt-4 space-y-4">
                  {steps.map((step, index) => {
                    const paper = byId.get(step.id);
                    if (!paper) return null;
                    return (
                      <li key={step.id} className="panel p-5">
                        <div className="flex items-start gap-3">
                          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                            {index + 1}
                          </span>
                          <div className="min-w-0">
                            <PaperHeader paper={paper} onDetails={() => setSelected(paper)} />
                            <p className="mt-3 text-sm">
                              <span className="text-muted-foreground">Why now: </span>
                              {step.why}
                            </p>
                            <p className="mt-1.5 text-sm">
                              <span className="text-muted-foreground">Take away: </span>
                              {step.takeaway}
                            </p>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}

          {extras.length > 0 && (
            <section>
              <h2 className="text-2xl">{result.order.length ? "Also relevant" : "Papers found"}</h2>
              <ul className="mt-4 space-y-3">
                {extras.map((paper) => (
                  <li key={paper.id} className="panel p-5">
                    <PaperHeader paper={paper} onDetails={() => setSelected(paper)} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {result.searchTips.length > 0 && (
            <section className="panel p-6">
              <h2 className="text-xs tracking-wide text-muted-foreground uppercase">
                Keep searching
              </h2>
              <ul className="mt-3 space-y-2 text-sm">
                {result.searchTips.map((tip) => (
                  <li key={tip} className="flex gap-2">
                    <span className="text-primary">→</span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {selected && (
        <PaperDetailsPanel
          paper={selected}
          topic={result?.topic ?? topic}
          onClose={() => setSelected(null)}
        />
      )}
    </WorkspaceShell>
  );
}

function PaperHeader({ paper, onDetails }: { paper: ResearchPaper; onDetails: () => void }) {
  const link = paper.openAccessUrl ?? paper.doi;
  return (
    <>
      <h3 className="text-base leading-snug font-semibold">
        {link ? (
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-start gap-1.5 hover:text-primary"
          >
            {paper.title}
            <ExternalLink className="mt-1 size-3.5 shrink-0 opacity-60" />
          </a>
        ) : (
          paper.title
        )}
      </h3>
      <p className="mt-1 text-xs text-muted-foreground">
        {paper.authors.length ? paper.authors.join(", ") : "Unknown authors"}
        {paper.year ? ` · ${paper.year}` : ""}
        {paper.venue ? ` · ${paper.venue}` : ""}
      </p>
      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Quote className="size-3" />
        {paper.citations.toLocaleString()} citations
        {paper.source ? ` · ${paper.source}` : ""}
      </p>
      {paper.citation && (
        <p className="mt-2 border-l border-border pl-3 text-xs leading-relaxed text-muted-foreground">
          {paper.citation}
        </p>
      )}
      <button
        onClick={onDetails}
        className="mt-3 flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs transition-colors hover:bg-secondary"
      >
        <Sparkles className="size-3.5" /> Details & save
      </button>
    </>

  );
}
