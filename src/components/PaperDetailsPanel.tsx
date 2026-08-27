import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { BookmarkCheck, BookmarkPlus, ExternalLink, Loader2, Quote, X } from "lucide-react";
import { toast } from "sonner";

import { paperDetails, savePaperToReadingList } from "@/lib/research.functions";
import type { PaperDetails, ResearchPaper } from "@/lib/research-types";

export function PaperDetailsPanel({
  paper,
  topic,
  onClose,
}: {
  paper: ResearchPaper;
  topic: string;
  onClose: () => void;
}) {
  const loadDetails = useServerFn(paperDetails);
  const savePaper = useServerFn(savePaperToReadingList);

  const [details, setDetails] = useState<PaperDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    setDetails(null);
    setSaved(false);

    void (async () => {
      try {
        const data = (await loadDetails({
          data: { paperId: paper.id, topic },
        })) as PaperDetails;
        if (!cancelled) setDetails(data);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load this paper.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paper.id, topic]);

  async function save() {
    if (saving || saved) return;
    setSaving(true);
    try {
      await savePaper({
        data: {
          paperId: paper.id,
          title: paper.title,
          authors: paper.authors,
          year: paper.year,
          venue: paper.venue,
          citations: paper.citations,
          url: paper.openAccessUrl ?? paper.doi,
          doi: paper.doi,
          abstract: (details?.abstract ?? paper.abstract ?? "").slice(0, 6000) || null,
          keyContribution: details?.keyContribution || null,
          topic: topic || null,
        },
      });
      setSaved(true);
      toast.success("Saved to your reading list");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save that paper");
    } finally {
      setSaving(false);
    }
  }

  const link = details?.openAccessUrl ?? paper.openAccessUrl ?? paper.doi;
  const abstract = details?.abstract ?? paper.abstract;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        aria-label="Close paper details"
        onClick={onClose}
        className="absolute inset-0 bg-foreground/30 backdrop-blur-[2px]"
      />
      <aside
        role="dialog"
        aria-label={`Details for ${paper.title}`}
        className="relative flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-border bg-background shadow-2xl"
      >
        <div className="sticky top-0 flex items-start justify-between gap-4 border-b border-border bg-background/95 px-6 py-4 backdrop-blur">
          <div className="min-w-0">
            <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
              Paper details
            </p>
            <h2 className="mt-1 text-lg leading-snug font-semibold">{paper.title}</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-7 px-6 py-6">
          <div>
            <p className="text-xs text-muted-foreground">
              {paper.authors.length ? paper.authors.join(", ") : "Unknown authors"}
              {paper.year ? ` · ${paper.year}` : ""}
              {paper.venue ? ` · ${paper.venue}` : ""}
            </p>
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Quote className="size-3" />
              {paper.citations.toLocaleString()} citations
              {details?.referenceCount ? ` · ${details.referenceCount} references` : ""}
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                onClick={() => void save()}
                disabled={saving || saved}
                className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-transform hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-70"
              >
                {saving ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : saved ? (
                  <BookmarkCheck className="size-4" />
                ) : (
                  <BookmarkPlus className="size-4" />
                )}
                {saved ? "In your reading list" : "Save to reading list"}
              </button>
              {link && (
                <a
                  href={link}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm transition-colors hover:bg-secondary"
                >
                  Open paper <ExternalLink className="size-3.5" />
                </a>
              )}
            </div>
          </div>

          {loading && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Reading the paper…
            </p>
          )}

          {error && (
            <p className="rounded-lg border border-border bg-secondary px-4 py-3 text-sm text-muted-foreground">
              {error}
            </p>
          )}

          {details?.analysisError && (
            <p className="rounded-lg border border-border bg-secondary px-4 py-3 text-sm text-muted-foreground">
              {details.analysisError}
            </p>
          )}

          {details?.keyContribution && (
            <section>
              <h3 className="text-xs tracking-wide text-muted-foreground uppercase">
                Key contribution
              </h3>
              <p className="mt-2 leading-relaxed">{details.keyContribution}</p>
            </section>
          )}

          {abstract && (
            <section>
              <h3 className="text-xs tracking-wide text-muted-foreground uppercase">Abstract</h3>
              <p className="mt-2 text-sm leading-relaxed text-foreground/90">{abstract}</p>
            </section>
          )}

          {!!details?.excerpts.length && (
            <section>
              <h3 className="text-xs tracking-wide text-muted-foreground uppercase">
                Relevant excerpts
              </h3>
              <ul className="mt-3 space-y-3">
                {details.excerpts.map((excerpt) => (
                  <li key={excerpt.quote} className="border-l-2 border-primary/60 pl-4">
                    <p className="text-sm italic">“{excerpt.quote}”</p>
                    <p className="mt-1 text-xs text-muted-foreground">{excerpt.relevance}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {!!details?.readingNotes.length && (
            <section>
              <h3 className="text-xs tracking-wide text-muted-foreground uppercase">
                While you read
              </h3>
              <ul className="mt-3 space-y-2 text-sm">
                {details.readingNotes.map((note) => (
                  <li key={note} className="flex gap-2">
                    <span className="text-primary">→</span>
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {!!details?.keywords.length && (
            <section>
              <h3 className="text-xs tracking-wide text-muted-foreground uppercase">Indexed as</h3>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {details.keywords.map((keyword) => (
                  <span
                    key={keyword}
                    className="rounded-full border border-border px-2.5 py-0.5 text-[11px] text-muted-foreground"
                  >
                    {keyword}
                  </span>
                ))}
              </div>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
